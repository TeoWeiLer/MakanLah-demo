import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  CACHED_DEMO_POLL_OPTIONS,
  CACHED_DEMO_REROLL_OPTIONS,
  DEFAULT_CONSTRAINTS,
  DEMO_PROFILES,
  DEMO_ROOM,
} from "@/lib/demo-fallback";
import { extractHardConstraints, normalizeStringList, recommendVerifiedSpots } from "@/lib/gemini";
import { resolveMrtStation } from "@/lib/mrt-midpoint";
import { checkRateLimit } from "@/lib/rate-limit";
import { haversineKm, resolveSgZone } from "@/lib/sg-zones";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { sanitizeMapsUri } from "@/lib/url-safety";
import type {
  ActiveConstraints,
  CuratedRestaurant,
  HawkerStall,
  Message,
  MuisEstablishment,
  Poll,
  PollOption,
  Profile,
} from "@/types/makanlah";

interface RecommendBody {
  roomId?: string;
  excludeVenues?: string[];
  excludeIds?: string[];
  excludeNames?: string[];
  midpointLat?: number;
  midpointLng?: number;
  midpointStation?: string;
  useFallback?: boolean;
  customOptions?: PollOption[];
  constraints?: ActiveConstraints;
  profiles?: Profile[];
}

const MUIS_SELECT_COLUMNS =
  "id, outlet_name, address, postal_code, lat, lng, cert_type, cert_number, expiry_date";

const CURATED_SELECT_COLUMNS =
  "id, name, address, postal_code, demo_zone, lat, lng, cuisine, avg_price_sgd, is_muis_halal, halal_status, muis_cert_number, vibes, signature_dishes, group_fit_notes, muis_verified_as_of, is_fully_vegetarian, has_vegetarian_options";

function isExcluded(name: string, excludeVenues: string[]): boolean {
  const norm = name.toLowerCase().trim();
  return excludeVenues.some((ex) => {
    const clean = ex.toLowerCase().trim();
    return clean.length > 0 && (norm === clean || norm.includes(clean) || clean.includes(norm));
  });
}

function isExcludedById(
  rawId: string,
  excludeIds: string[],
  prefix?: "curated" | "muis"
): boolean {
  if (excludeIds.length === 0) return false;
  const cleanId = rawId.trim().toLowerCase();
  const shortId = cleanId.slice(0, 12);
  const candidateKeys = new Set<string>([cleanId]);
  if (prefix) {
    candidateKeys.add(`${prefix}:${cleanId}`);
    candidateKeys.add(`opt-${prefix}-${shortId}`);
    candidateKeys.add(`opt-swap-${shortId}`);
  }
  return excludeIds.some((ex) => candidateKeys.has(ex.trim().toLowerCase()));
}

function isExcludedOption(
  option: PollOption,
  excludeIds: string[],
  excludeNames: string[]
): boolean {
  if (isExcludedById(option.id, excludeIds)) {
    return true;
  }
  return isExcluded(option.name, excludeNames);
}

function sanitizePollOption(option: PollOption): PollOption {
  const fallbackQuery = option.address
    ? `${option.name}, ${option.address}, Singapore`
    : `${option.name}, Singapore`;
  return {
    ...option,
    maps_url: sanitizeMapsUri(option.maps_url, fallbackQuery),
  };
}

function pickCachedFallbackOptions(
  excludeIds: string[],
  excludeNames: string[],
  anchorLat?: number,
  anchorLng?: number
): PollOption[] {
  const sortByMidpoint = (list: PollOption[]): PollOption[] => {
    if (
      typeof anchorLat !== "number" ||
      typeof anchorLng !== "number" ||
      !Number.isFinite(anchorLat) ||
      !Number.isFinite(anchorLng)
    ) {
      return list;
    }
    return [...list].sort(
      (a, b) =>
        haversineKm(anchorLat, anchorLng, a.lat, a.lng) -
        haversineKm(anchorLat, anchorLng, b.lat, b.lng)
    );
  };

  const primary = CACHED_DEMO_POLL_OPTIONS.filter(
    (o) => !isExcludedOption(o, excludeIds, excludeNames)
  );
  if (primary.length >= 2) {
    return sortByMidpoint(primary);
  }
  const reroll = CACHED_DEMO_REROLL_OPTIONS.filter(
    (o) => !isExcludedOption(o, excludeIds, excludeNames)
  );
  if (reroll.length >= 2) {
    return sortByMidpoint(reroll);
  }
  const combined = [...primary, ...reroll];
  return sortByMidpoint(combined.length > 0 ? combined : CACHED_DEMO_POLL_OPTIONS);
}

function mapMuisRows(
  rows: Record<string, unknown>[],
  zoneLat: number,
  zoneLng: number
): Array<{ row: MuisEstablishment; distKm: number }> {
  return rows
    .map((row) => ({
      id: String(row.id),
      outlet_name: String(row.outlet_name ?? "").trim(),
      address: String(row.address ?? "").trim(),
      postal_code: row.postal_code ? String(row.postal_code) : null,
      lat: Number(row.lat),
      lng: Number(row.lng),
      cert_type: row.cert_type ? String(row.cert_type) : null,
      cert_number: row.cert_number ? String(row.cert_number) : null,
      expiry_date: row.expiry_date ? String(row.expiry_date) : null,
    }))
    .filter(
      (row) =>
        row.outlet_name.length > 0 &&
        Number.isFinite(row.lat) &&
        Number.isFinite(row.lng)
    )
    .map((row) => ({
      row,
      distKm: haversineKm(zoneLat, zoneLng, row.lat, row.lng),
    }))
    .sort((a, b) => a.distKm - b.distKm);
}

function mapCuratedRows(
  rows: Record<string, unknown>[],
  zoneLat: number,
  zoneLng: number,
  preferFullyVeg: boolean
): CuratedRestaurant[] {
  return rows
    .map((row): CuratedRestaurant => {
      const vibes = normalizeStringList(row.vibes);
      const sigDishes = normalizeStringList(row.signature_dishes);
      return {
        id: String(row.id),
        name: String(row.name ?? "").trim(),
        address: String(row.address ?? "").trim(),
        postal_code: row.postal_code ? String(row.postal_code) : null,
        demo_zone: row.demo_zone ? String(row.demo_zone) : null,
        lat: Number(row.lat),
        lng: Number(row.lng),
        cuisine: row.cuisine ? String(row.cuisine) : null,
        avg_price_sgd:
          row.avg_price_sgd !== null && row.avg_price_sgd !== undefined
            ? Number(row.avg_price_sgd)
            : null,
        is_muis_halal: Boolean(row.is_muis_halal),
        halal_status: row.halal_status ? String(row.halal_status) : null,
        muis_cert_number: row.muis_cert_number ? String(row.muis_cert_number) : null,
        vibes: vibes.length > 0 ? vibes : null,
        signature_dishes: sigDishes.length > 0 ? sigDishes : null,
        group_fit_notes: row.group_fit_notes ? String(row.group_fit_notes) : null,
        muis_verified_as_of: row.muis_verified_as_of ? String(row.muis_verified_as_of) : null,
        is_fully_vegetarian: Boolean(row.is_fully_vegetarian),
        has_vegetarian_options: Boolean(row.has_vegetarian_options),
      };
    })
    .filter(
      (row) =>
        row.name.length > 0 &&
        Number.isFinite(row.lat) &&
        Number.isFinite(row.lng)
    )
    .sort((a, b) => {
      if (preferFullyVeg) {
        const aFull = a.is_fully_vegetarian ? 0 : 1;
        const bFull = b.is_fully_vegetarian ? 0 : 1;
        if (aFull !== bFull) return aFull - bFull;
      }
      return (
        haversineKm(zoneLat, zoneLng, a.lat, a.lng) -
        haversineKm(zoneLat, zoneLng, b.lat, b.lng)
      );
    });
}

export async function POST(request: NextRequest) {
  const rateLimited = checkRateLimit(request, "recommend", 45, 60_000);
  if (rateLimited) return rateLimited;

  try {
    const body = (await request.json()) as RecommendBody;
    const roomId = body.roomId?.trim() || DEMO_ROOM.id;
    const legacyExcludeVenues = Array.isArray(body.excludeVenues)
      ? body.excludeVenues.map((v) => String(v).trim()).filter(Boolean)
      : [];
    const excludeIds = Array.isArray(body.excludeIds)
      ? body.excludeIds.map((v) => String(v).trim()).filter(Boolean)
      : [];
    const excludeNamesInput = Array.isArray(body.excludeNames)
      ? body.excludeNames.map((v) => String(v).trim()).filter(Boolean)
      : [];

    const demoIdToName = new Map<string, string>(
      [...CACHED_DEMO_POLL_OPTIONS, ...CACHED_DEMO_REROLL_OPTIONS].map((o) => [
        o.id.toLowerCase(),
        o.name,
      ])
    );
    const resolvedDemoNames = excludeIds
      .map((id) => demoIdToName.get(id.toLowerCase()))
      .filter((name): name is string => Boolean(name));

    const excludeVenues = Array.from(
      new Set([...legacyExcludeVenues, ...excludeNamesInput, ...resolvedDemoNames])
    );

    const rawMidpointStation =
      typeof body.midpointStation === "string" ? body.midpointStation.trim() : "";
    const resolvedMidpointMrt = rawMidpointStation
      ? resolveMrtStation(rawMidpointStation)
      : null;
    const hasValidMidpointCoords =
      typeof body.midpointLat === "number" &&
      typeof body.midpointLng === "number" &&
      Number.isFinite(body.midpointLat) &&
      Number.isFinite(body.midpointLng) &&
      body.midpointLat >= 1.1 &&
      body.midpointLat <= 1.55 &&
      body.midpointLng >= 103.5 &&
      body.midpointLng <= 104.2;

    const midpointAnchor = hasValidMidpointCoords
      ? {
          lat: body.midpointLat as number,
          lng: body.midpointLng as number,
          label: rawMidpointStation || resolvedMidpointMrt?.name || "MRT Midpoint",
        }
      : resolvedMidpointMrt
        ? {
            lat: resolvedMidpointMrt.lat,
            lng: resolvedMidpointMrt.lng,
            label: rawMidpointStation || resolvedMidpointMrt.name,
          }
        : null;

    const useFallback = Boolean(body.useFallback);
    const customOptions =
      Array.isArray(body.customOptions) && body.customOptions.length > 0
        ? body.customOptions
        : null;

    const supabase = getSupabaseServerClient();

    let constraints: ActiveConstraints = body.constraints ?? DEFAULT_CONSTRAINTS;
    let profiles: Profile[] = body.profiles?.length ? body.profiles : DEMO_PROFILES;
    let fallbackMemberId = profiles[0]?.id ?? "weilin";

    if (supabase && !customOptions) {
      const [roomRes, profilesRes] = await Promise.all([
        supabase.from("rooms").select("member_ids, active_constraints").eq("id", roomId).single(),
        supabase.from("profiles").select("*"),
      ]);

      if (!roomRes.error && roomRes.data) {
        if (!body.constraints && roomRes.data.active_constraints) {
          constraints = roomRes.data.active_constraints as ActiveConstraints;
        }
        if (Array.isArray(roomRes.data.member_ids) && roomRes.data.member_ids.length > 0) {
          fallbackMemberId = String(roomRes.data.member_ids[0]);
        }
      }
      if (!profilesRes.error && Array.isArray(profilesRes.data) && profilesRes.data.length > 0) {
        if (!body.profiles?.length) {
          profiles = profilesRes.data as Profile[];
        }
        if (!fallbackMemberId) {
          fallbackMemberId = String((profilesRes.data[0] as Record<string, unknown>).id);
        }
      }
    } else if (supabase && customOptions) {
      const roomRes = await supabase
        .from("rooms")
        .select("member_ids")
        .eq("id", roomId)
        .single();
      if (!roomRes.error && Array.isArray(roomRes.data?.member_ids) && roomRes.data.member_ids.length > 0) {
        fallbackMemberId = String(roomRes.data.member_ids[0]);
      }
    }

    const zone = resolveSgZone(constraints.location_anchor, constraints.decisions?.location_zone);

    const normalizedConstraintAnchor = (constraints.location_anchor ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+mrt$/i, "")
      .trim();
    const normalizedMidpointLabel = (midpointAnchor?.label ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+mrt$/i, "")
      .trim();
    const decisionZoneId = constraints.decisions?.location_zone;
    const hasExplicitDecisionZone =
      Boolean(decisionZoneId) &&
      decisionZoneId !== "unspecified" &&
      decisionZoneId !== "other";

    const constraintAnchorMatchesMidpoint =
      !normalizedConstraintAnchor ||
      (normalizedMidpointLabel.length > 0 &&
        (normalizedConstraintAnchor.includes(normalizedMidpointLabel) ||
          normalizedMidpointLabel.includes(normalizedConstraintAnchor)));

    const explicitZoneOverridesMidpoint =
      (normalizedConstraintAnchor.length > 0 && !constraintAnchorMatchesMidpoint) ||
      (!normalizedConstraintAnchor && hasExplicitDecisionZone && !rawMidpointStation);

    const useMidpointAnchor = Boolean(midpointAnchor) && !explicitZoneOverridesMidpoint;
    const anchorLat = useMidpointAnchor && midpointAnchor ? midpointAnchor.lat : zone.lat;
    const anchorLng = useMidpointAnchor && midpointAnchor ? midpointAnchor.lng : zone.lng;
    const anchorLabel = useMidpointAnchor && midpointAnchor ? midpointAnchor.label : zone.label;

    const effectiveConstraints: ActiveConstraints =
      useMidpointAnchor && midpointAnchor && !constraints.location_anchor
        ? { ...constraints, location_anchor: midpointAnchor.label }
        : constraints;

    const hardConstraints = extractHardConstraints(profiles, effectiveConstraints);
    const isMuisLocked = hardConstraints.some(
      (c) => c.toUpperCase().includes("MUIS") || c.toUpperCase().includes("HALAL")
    );
    const needsVegetarian = Boolean(
      effectiveConstraints.needs_vegetarian ||
        (effectiveConstraints.vegetarian_mode && effectiveConstraints.vegetarian_mode !== "none") ||
        hardConstraints.includes("VEGETARIAN")
    );
    const preferFullyVeg = effectiveConstraints.vegetarian_mode === "fully_vegetarian";

    let options: PollOption[] = [];
    let outOfZoneNote: string | null = null;
    let muisScannedCount = 38;

    if (customOptions) {
      // Instant swap poll creation (<300ms) from Awkwardness Shield CTA
      options = customOptions;
      muisScannedCount = 3747;
    } else if (useFallback) {
      options = pickCachedFallbackOptions(
        excludeIds,
        excludeVenues,
        useMidpointAnchor ? anchorLat : undefined,
        useMidpointAnchor ? anchorLng : undefined
      );
    } else {
      let curatedRestaurants: CuratedRestaurant[] = [];
      let muisCandidates: MuisEstablishment[] = [];
      let hawkerStalls: HawkerStall[] = [];
      let effectiveExcludeVenues = excludeVenues;
      let didFallbackEmptyPool = false;

      if (supabase) {
        const tightDelta = 0.025; // ~2.8km bounding box
        const wideDelta = 0.06; // ~6.5km bounding box

        let curatedQuery = supabase
          .from("curated_restaurants")
          .select(CURATED_SELECT_COLUMNS);

        if (isMuisLocked) {
          curatedQuery = curatedQuery.eq("is_muis_halal", true);
        }
        if (needsVegetarian) {
          curatedQuery = curatedQuery.or(
            "is_fully_vegetarian.eq.true,has_vegetarian_options.eq.true"
          );
        }

        const [curatedRes, muisTightRes, muisCountRes, hawkerRes] = await Promise.all([
          curatedQuery.limit(200),
          supabase
            .from("muis_establishments")
            .select(MUIS_SELECT_COLUMNS)
            .gte("lat", anchorLat - tightDelta)
            .lte("lat", anchorLat + tightDelta)
            .gte("lng", anchorLng - tightDelta)
            .lte("lng", anchorLng + tightDelta)
            .limit(200),
          supabase.from("muis_establishments").select("id", { count: "exact", head: true }),
          supabase.from("hawker_stalls").select("*").limit(500),
        ]);

        let allCurated: CuratedRestaurant[] = [];
        if (!curatedRes.error && Array.isArray(curatedRes.data) && curatedRes.data.length > 0) {
          allCurated = mapCuratedRows(
            curatedRes.data as Record<string, unknown>[],
            anchorLat,
            anchorLng,
            preferFullyVeg
          );
        }

        if (typeof muisCountRes.count === "number" && muisCountRes.count > 0) {
          muisScannedCount = muisCountRes.count;
        }

        let rawMuisRows: Record<string, unknown>[] =
          !muisTightRes.error && Array.isArray(muisTightRes.data)
            ? (muisTightRes.data as Record<string, unknown>[])
            : [];

        // Expand to ~6.5km bounding box if fewer than 15 verified rows found in tight box
        if (rawMuisRows.length < 15) {
          const muisWideRes = await supabase
            .from("muis_establishments")
            .select(MUIS_SELECT_COLUMNS)
            .gte("lat", anchorLat - wideDelta)
            .lte("lat", anchorLat + wideDelta)
            .gte("lng", anchorLng - wideDelta)
            .lte("lng", anchorLng + wideDelta)
            .limit(200);

          if (
            !muisWideRes.error &&
            Array.isArray(muisWideRes.data) &&
            muisWideRes.data.length > rawMuisRows.length
          ) {
            rawMuisRows = muisWideRes.data as Record<string, unknown>[];
          }
        }

        let allMuis: MuisEstablishment[] = [];
        // Only expand island-wide & set outOfZoneNote if even 0.06 bounding box returned 0 rows
        if (rawMuisRows.length === 0) {
          const muisIslandRes = await supabase
            .from("muis_establishments")
            .select(MUIS_SELECT_COLUMNS)
            .limit(200);

          if (
            !muisIslandRes.error &&
            Array.isArray(muisIslandRes.data) &&
            muisIslandRes.data.length > 0
          ) {
            const sortedIsland = mapMuisRows(
              muisIslandRes.data as Record<string, unknown>[],
              anchorLat,
              anchorLng
            );
            allMuis = sortedIsland.slice(0, 40).map((item) => item.row);
            if (allCurated.length === 0) {
              outOfZoneNote = `No verified MUIS outlets within 6.5km of ${anchorLabel} in our registry — showing the nearest MUIS-verified options across Singapore instead.`;
            }
          }
        } else {
          const sorted = mapMuisRows(rawMuisRows, anchorLat, anchorLng);
          allMuis = sorted.slice(0, 50).map((item) => item.row);
        }

        // Apply Shuffle / Veto exclusions with safe fallback so pool never empties completely
        const filteredCurated = allCurated.filter(
          (r) =>
            !isExcludedById(r.id, excludeIds, "curated") && !isExcluded(r.name, excludeVenues)
        );
        const filteredMuis = allMuis.filter(
          (r) =>
            !isExcludedById(r.id, excludeIds, "muis") && !isExcluded(r.outlet_name, excludeVenues)
        );

        if (filteredCurated.length > 0 || filteredMuis.length > 0) {
          curatedRestaurants = filteredCurated.slice(0, 40);
          muisCandidates = filteredMuis.slice(0, 30);
        } else if (allCurated.length > 0 || allMuis.length > 0) {
          curatedRestaurants = allCurated.slice(0, 40);
          muisCandidates = allMuis.slice(0, 30);
          effectiveExcludeVenues = [];
          didFallbackEmptyPool = true;
        }

        if (!hawkerRes.error && Array.isArray(hawkerRes.data)) {
          hawkerStalls = (hawkerRes.data as Record<string, unknown>[]).map((row) => ({
            id: String(row.id),
            centre_name: String(row.centre_name ?? "").trim(),
            lat: Number(row.lat),
            lng: Number(row.lng),
            stall_name: String(row.stall_name ?? "").trim(),
            unit_no: row.unit_no ? String(row.unit_no) : null,
            cuisine: row.cuisine ? String(row.cuisine) : null,
            is_muis_halal: Boolean(row.is_muis_halal),
            avg_price_sgd:
              row.avg_price_sgd !== null && row.avg_price_sgd !== undefined
                ? Number(row.avg_price_sgd)
                : null,
            signature_dish: row.signature_dish ? String(row.signature_dish) : null,
          }));
        }
      }

      options = await recommendVerifiedSpots({
        constraints: effectiveConstraints,
        profiles,
        curatedRestaurants,
        muisCandidates,
        hawkerStalls,
        excludeVenues: effectiveExcludeVenues,
        outOfZoneNote,
      });

      if (
        !didFallbackEmptyPool &&
        (excludeIds.length > 0 || excludeVenues.length > 0)
      ) {
        const nonExcluded = options.filter(
          (opt) => !isExcludedOption(opt, excludeIds, excludeVenues)
        );
        if (nonExcluded.length > 0) {
          options = nonExcluded;
        }
      }

      if (useMidpointAnchor && options.length > 1) {
        options = [...options].sort(
          (a, b) =>
            haversineKm(anchorLat, anchorLng, a.lat, a.lng) -
            haversineKm(anchorLat, anchorLng, b.lat, b.lng)
        );
      }
    }

    options = options.map(sanitizePollOption);

    const now = new Date().toISOString();
    let poll: Poll = {
      id: `poll-${randomUUID()}`,
      room_id: roomId,
      message_id: null,
      winning_option_id: null,
      options,
      status: "open",
      created_at: now,
    };

    let message: Message = {
      id: `msg-${randomUUID()}`,
      room_id: roomId,
      sender_id: "ai",
      content: JSON.stringify({ poll_id: poll.id }),
      message_type: "poll",
      created_at: now,
    };

    if (supabase) {
      // Live schema has messages.sender_id as uuid FK -> profiles.id (nullable or UUID)
      // and polls.message_id as uuid FK -> messages.id. Insert messages FIRST, then polls!
      let msgInsert = await supabase
        .from("messages")
        .insert({
          room_id: roomId,
          sender_id: null,
          content: JSON.stringify({ poll_id: null }),
          message_type: "poll",
          metadata: {},
        })
        .select("*")
        .single();

      if (msgInsert.error && fallbackMemberId) {
        msgInsert = await supabase
          .from("messages")
          .insert({
            room_id: roomId,
            sender_id: fallbackMemberId,
            content: JSON.stringify({ poll_id: null }),
            message_type: "poll",
            metadata: {},
          })
          .select("*")
          .single();
      }

      if (msgInsert.error) {
        msgInsert = await supabase
          .from("messages")
          .insert({
            room_id: roomId,
            sender_id: fallbackMemberId || "ai",
            content: JSON.stringify({ poll_id: null }),
            message_type: "poll",
          })
          .select("*")
          .single();
      }

      const insertedMsgId =
        !msgInsert.error && msgInsert.data
          ? String((msgInsert.data as Record<string, unknown>).id)
          : null;

      let pollInsert = await supabase
        .from("polls")
        .insert({
          room_id: roomId,
          message_id: insertedMsgId,
          options,
          status: "open",
        })
        .select("*")
        .single();

      if (pollInsert.error && insertedMsgId) {
        pollInsert = await supabase
          .from("polls")
          .insert({
            room_id: roomId,
            options,
            status: "open",
          })
          .select("*")
          .single();
      }

      if (!pollInsert.error && pollInsert.data) {
        const pRow = pollInsert.data as Record<string, unknown>;
        poll = {
          id: String(pRow.id),
          room_id: String(pRow.room_id),
          message_id: typeof pRow.message_id === "string" ? pRow.message_id : insertedMsgId,
          winning_option_id:
            typeof pRow.winning_option_id === "string" ? pRow.winning_option_id : null,
          options: Array.isArray(pRow.options)
            ? (pRow.options as PollOption[]).map(sanitizePollOption)
            : options,
          status: typeof pRow.status === "string" ? pRow.status : "open",
          created_at: typeof pRow.created_at === "string" ? pRow.created_at : now,
        };
      }

      const pollContent = JSON.stringify({ poll_id: poll.id });

      if (insertedMsgId) {
        const msgUpdate = await supabase
          .from("messages")
          .update({
            content: pollContent,
            metadata: { poll_id: poll.id },
          })
          .eq("id", insertedMsgId)
          .select("*")
          .single();

        if (msgUpdate.error) {
          await supabase
            .from("messages")
            .update({ content: pollContent })
            .eq("id", insertedMsgId);
        }

        const mRow =
          (!msgUpdate.error && msgUpdate.data
            ? (msgUpdate.data as Record<string, unknown>)
            : (msgInsert.data as Record<string, unknown>)) ?? {};

        message = {
          id: insertedMsgId,
          room_id: String(mRow.room_id ?? roomId),
          sender_id: mRow.sender_id ? String(mRow.sender_id) : "ai",
          content: pollContent,
          message_type: "poll",
          created_at: String(mRow.created_at ?? now),
        };
      } else {
        message = {
          ...message,
          content: pollContent,
        };
      }

      if (outOfZoneNote !== null) {
        await supabase
          .from("rooms")
          .update({
            active_constraints: {
              ...constraints,
              out_of_zone_note: outOfZoneNote,
            },
          })
          .eq("id", roomId);
      }
    }

    return NextResponse.json({
      poll,
      message,
      outOfZoneNote,
      muisScannedCount,
    });
  } catch (err) {
    console.error("[/api/recommend] Error:", err);
    return NextResponse.json(
      { error: "Failed to generate recommendations" },
      { status: 500 }
    );
  }
}
