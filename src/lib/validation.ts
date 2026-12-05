import { NextRequest } from "next/server";
import { DEFAULT_CONSTRAINTS } from "@/lib/demo-fallback";
import { DEFAULT_SG_COORDS } from "@/lib/sg-map-urls";
import { sanitizeMapsUri } from "@/lib/url-safety";
import type {
  ActiveConstraints,
  HawkerStallSummary,
  Message,
  PollOption,
  PollVote,
  Profile,
  VoteType,
} from "@/types/makanlah";

export type VenueOption = PollOption;
export type DecideTrigger = "tie_breaker" | "anything_lah" | "consensus";

export const DEFAULT_MAX_BODY_BYTES = 65_536; // 64 KB

export type ParsedJsonResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: 400 | 413; error: string };

export interface ValidatedDecidePayload {
  pollId?: string;
  options: VenueOption[];
  votes: PollVote[];
  constraints: ActiveConstraints;
  profiles: Profile[];
  trigger: DecideTrigger;
}

export interface ValidatedMidpointPayload {
  stations: string[];
  locations: string[];
  messages: Array<{ content: string; message_type: Message["message_type"] }>;
}

export type PayloadValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; status: 400; error: string };

export async function readValidatedJsonBody(
  req: NextRequest,
  maxBytes = DEFAULT_MAX_BODY_BYTES
): Promise<ParsedJsonResult> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return { ok: false, status: 413, error: "Request payload exceeds maximum allowed size." };
    }
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return { ok: false, status: 400, error: "Unable to read request body." };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return { ok: false, status: 413, error: "Request payload exceeds maximum allowed size." };
  }

  if (rawText.trim().length === 0) {
    return { ok: true, data: {} };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON body." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: "JSON body must be an object." };
  }

  return { ok: true, data: parsed as Record<string, unknown> };
}

export function cleanSingleLine(val: unknown, maxLen: number, fallback = ""): string {
  if (typeof val !== "string") return fallback;
  return val.replace(/[\r\n\t\x00-\x1f\x7f]+/g, " ").trim().slice(0, maxLen) || fallback;
}

function cleanStringArray(val: unknown, maxItems = 10, maxItemLen = 40): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item !== "string") continue;
    const cleaned = cleanSingleLine(item, maxItemLen);
    if (cleaned && !seen.has(cleaned.toLowerCase())) {
      seen.add(cleaned.toLowerCase());
      out.push(cleaned);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

export function sanitizeStringList(val: unknown, maxItems = 15, maxItemLen = 80): string[] {
  return cleanStringArray(val, maxItems, maxItemLen);
}

export function sanitizeMessages(raw: unknown): Message[] {
  if (!Array.isArray(raw)) return [];
  const out: Message[] = [];
  for (let i = 0; i < raw.length && out.length < 40; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.content !== "string") continue;
    const content = record.content
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+/g, "")
      .trim()
      .slice(0, 500);
    if (!content) continue;

    const rawType = record.message_type;
    const message_type: Message["message_type"] =
      rawType === "text" || rawType === "ai_nudge" || rawType === "poll"
        ? rawType
        : record.type === "mascot" || record.type === "system"
          ? "ai_nudge"
          : "text";

    out.push({
      id: cleanSingleLine(record.id, 64, `msg-${i}`),
      room_id: cleanSingleLine(record.room_id, 64, "friday-makan-gang"),
      sender_id: cleanSingleLine(record.sender_id ?? record.personaId, 64, "guest"),
      content,
      message_type,
      created_at:
        typeof record.created_at === "string" && record.created_at.length <= 40
          ? record.created_at
          : typeof record.createdAt === "string" && record.createdAt.length <= 40
            ? record.createdAt
            : new Date().toISOString(),
    });
  }
  return out;
}

export function sanitizeActiveConstraints(raw: unknown): ActiveConstraints {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      ...DEFAULT_CONSTRAINTS,
      hard_constraints: [...DEFAULT_CONSTRAINTS.hard_constraints],
      vetoed_cuisines: [...DEFAULT_CONSTRAINTS.vetoed_cuisines],
      desired_vibes: [...DEFAULT_CONSTRAINTS.desired_vibes],
    };
  }

  const r = raw as Record<string, unknown>;
  const hard_constraints = cleanStringArray(r.hard_constraints, 10, 40);

  if (
    (r.require_muis_halal === true || r.halalRequired === true) &&
    !hard_constraints.some((c) => c.toUpperCase() === "MUIS_HALAL")
  ) {
    hard_constraints.push("MUIS_HALAL");
  }

  const hasVegHard = hard_constraints.some((c) => c.toUpperCase() === "VEGETARIAN");
  const needs_vegetarian =
    r.needs_vegetarian === true || r.require_vegetarian === true || hasVegHard;

  let budget_max_sgd: number | null = null;
  const rawBudget = r.budget_max_sgd ?? r.maxBudgetSgd;
  if (typeof rawBudget === "number" && Number.isFinite(rawBudget)) {
    const rounded = Math.round(rawBudget);
    if (rounded >= 5 && rounded <= 500) {
      budget_max_sgd = rounded;
    }
  }

  const rawLocation = r.location_anchor ?? r.area;
  const location_anchor =
    typeof rawLocation === "string" ? cleanSingleLine(rawLocation, 80) || null : null;

  const vetoed_cuisines = cleanStringArray(r.vetoed_cuisines ?? r.avoidCuisines, 10, 40);
  const desired_vibes = cleanStringArray(r.desired_vibes ?? r.vibes, 10, 40);

  const passive_loop_detected =
    r.passive_loop_detected === true || r.anythingLahDetected === true;
  const ready_to_suggest = r.ready_to_suggest === true;
  const wants_hawker = r.wants_hawker === true;

  const vegetarian_mode: ActiveConstraints["vegetarian_mode"] =
    r.vegetarian_mode === "fully_vegetarian"
      ? "fully_vegetarian"
      : r.vegetarian_mode === "veg_options" || needs_vegetarian
        ? "veg_options"
        : "none";

  const indecision_score =
    typeof r.indecision_score === "number" && Number.isFinite(r.indecision_score)
      ? Math.min(1, Math.max(0, r.indecision_score))
      : 0;

  const suggested_venue_name =
    typeof r.suggested_venue_name === "string"
      ? cleanSingleLine(r.suggested_venue_name, 100) || null
      : null;
  const suggested_venue_vibe =
    typeof r.suggested_venue_vibe === "string"
      ? cleanSingleLine(r.suggested_venue_vibe, 80) || null
      : null;
  const out_of_zone_note =
    typeof r.out_of_zone_note === "string"
      ? cleanSingleLine(r.out_of_zone_note, 200) || null
      : null;
  const last_analyzed_message_at =
    typeof r.last_analyzed_message_at === "string" && r.last_analyzed_message_at.length <= 40
      ? r.last_analyzed_message_at
      : undefined;

  return {
    hard_constraints,
    location_anchor,
    budget_max_sgd,
    vetoed_cuisines,
    desired_vibes,
    passive_loop_detected,
    ready_to_suggest,
    wants_hawker,
    needs_vegetarian,
    vegetarian_mode,
    suggested_venue_name,
    suggested_venue_vibe,
    indecision_score,
    ...(last_analyzed_message_at ? { last_analyzed_message_at } : {}),
    out_of_zone_note,
  };
}

export const sanitizeConstraints = sanitizeActiveConstraints;

function sanitizeHawkerStalls(raw: unknown): HawkerStallSummary[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: HawkerStallSummary[] = [];
  for (let i = 0; i < raw.length && out.length < 24; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const s = item as Record<string, unknown>;
    const stall_name = cleanSingleLine(s.stall_name, 100);
    if (!stall_name) continue;
    const avgPrice =
      typeof s.avg_price_sgd === "number" && Number.isFinite(s.avg_price_sgd)
        ? Math.min(200, Math.max(1, Math.round(s.avg_price_sgd)))
        : null;
    out.push({
      stall_name,
      unit_no: typeof s.unit_no === "string" ? cleanSingleLine(s.unit_no, 24) || null : null,
      cuisine: typeof s.cuisine === "string" ? cleanSingleLine(s.cuisine, 60) || null : null,
      is_muis_halal: s.is_muis_halal === true,
      avg_price_sgd: avgPrice,
      signature_dish:
        typeof s.signature_dish === "string"
          ? cleanSingleLine(s.signature_dish, 100) || null
          : null,
    });
  }
  return out.length > 0 ? out : undefined;
}

export function sanitizeVenueOption(raw: unknown, index = 0): VenueOption | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const s = raw as Record<string, unknown>;
  const name = cleanSingleLine(s.name, 120);
  if (!name) return null;

  const address = cleanSingleLine(s.address, 200, "Singapore");
  const rawBadge = s.badge_type;
  const badge_type: VenueOption["badge_type"] =
    rawBadge === "muis_verified" || rawBadge === "mixed_hawker" || rawBadge === "maps_grounded"
      ? rawBadge
      : "maps_grounded";

  const lat =
    typeof s.lat === "number" && Number.isFinite(s.lat) && s.lat >= 1.1 && s.lat <= 1.5
      ? s.lat
      : DEFAULT_SG_COORDS.lat;
  const lng =
    typeof s.lng === "number" && Number.isFinite(s.lng) && s.lng >= 103.5 && s.lng <= 104.2
      ? s.lng
      : DEFAULT_SG_COORDS.lng;

  const walking_mins =
    typeof s.walking_mins === "number" && Number.isFinite(s.walking_mins)
      ? Math.min(120, Math.max(1, Math.round(s.walking_mins)))
      : undefined;

  const nearest_mrt =
    typeof s.nearest_mrt === "string" ? cleanSingleLine(s.nearest_mrt, 48) || undefined : undefined;

  const signature_dishes = cleanStringArray(s.signature_dishes, 8, 80);
  const hawker_stalls = sanitizeHawkerStalls(s.hawker_stalls);

  let decision_verification: VenueOption["decision_verification"];
  if (
    s.decision_verification &&
    typeof s.decision_verification === "object" &&
    !Array.isArray(s.decision_verification)
  ) {
    const dv = s.decision_verification as Record<string, unknown>;
    const clampUnit = (v: unknown, fb: number) =>
      typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fb;
    const groupFit =
      typeof dv.group_fit_pct === "number" && Number.isFinite(dv.group_fit_pct)
        ? Math.min(100, Math.max(0, Math.round(dv.group_fit_pct)))
        : 85;
    decision_verification = {
      fits_budget: clampUnit(dv.fits_budget, 0.9),
      respects_vetoes: clampUnit(dv.respects_vetoes, 0.9),
      group_fit_pct: groupFit,
    };
  }

  return {
    id: cleanSingleLine(s.id, 64, `opt-${index}`),
    name,
    badge_type,
    badge_label: cleanSingleLine(s.badge_label, 64, "Singapore Dining"),
    address,
    postal_code:
      typeof s.postal_code === "string" ? cleanSingleLine(s.postal_code, 16) || null : null,
    lat,
    lng,
    cuisine: cleanSingleLine(s.cuisine, 80, "Singapore Dining"),
    price_signal: cleanSingleLine(s.price_signal, 48, "$15–$25 / pax"),
    opening_hours: cleanSingleLine(s.opening_hours, 80, "Check hours on Maps"),
    vibe_tags: cleanStringArray(s.vibe_tags, 8, 40),
    why_it_works: cleanSingleLine(s.why_it_works, 280, "Matches your group preferences."),
    maps_url: sanitizeMapsUri(s.maps_url ?? s.mapsUri, `${name} ${address}`),
    ...(nearest_mrt ? { nearest_mrt } : {}),
    ...(walking_mins !== undefined ? { walking_mins } : {}),
    muis_cert_type:
      typeof s.muis_cert_type === "string" ? cleanSingleLine(s.muis_cert_type, 64) || null : null,
    muis_cert_number:
      typeof s.muis_cert_number === "string"
        ? cleanSingleLine(s.muis_cert_number, 64) || null
        : null,
    muis_expiry:
      typeof s.muis_expiry === "string" ? cleanSingleLine(s.muis_expiry, 40) || null : null,
    ...(typeof s.is_fully_vegetarian === "boolean"
      ? { is_fully_vegetarian: s.is_fully_vegetarian }
      : {}),
    ...(typeof s.has_vegetarian_options === "boolean"
      ? { has_vegetarian_options: s.has_vegetarian_options }
      : {}),
    ...(signature_dishes.length > 0 ? { signature_dishes } : {}),
    ...(hawker_stalls ? { hawker_stalls } : {}),
    ...(decision_verification ? { decision_verification } : {}),
  };
}

export function sanitizeVenueOptions(raw: unknown): VenueOption[] {
  if (!Array.isArray(raw)) return [];
  const out: VenueOption[] = [];
  for (let i = 0; i < raw.length && out.length < 12; i++) {
    const cleaned = sanitizeVenueOption(raw[i], i);
    if (cleaned) out.push(cleaned);
  }
  return out;
}

export function sanitizePollVotes(raw: unknown): PollVote[] {
  if (!Array.isArray(raw)) return [];
  const out: PollVote[] = [];
  for (let i = 0; i < raw.length && out.length < 60; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const v = item as Record<string, unknown>;
    const user_id = cleanSingleLine(v.user_id ?? v.personaId, 64);
    const option_id = cleanSingleLine(v.option_id ?? v.stallId, 64);
    if (!user_id || !option_id) continue;

    const rawVote = v.vote;
    const vote: VoteType =
      rawVote === "love"
        ? "love"
        : rawVote === "no" || rawVote === "nope"
          ? "no"
          : "yes";

    out.push({
      ...(typeof v.id === "string" ? { id: cleanSingleLine(v.id, 64) } : {}),
      poll_id: cleanSingleLine(v.poll_id, 64, "poll"),
      user_id,
      option_id,
      vote,
    });
  }
  return out;
}

export const sanitizeVotes = sanitizePollVotes;

export function sanitizeProfiles(raw: unknown): Profile[] {
  if (!Array.isArray(raw)) return [];
  const out: Profile[] = [];
  for (let i = 0; i < raw.length && out.length < 20; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const p = item as Record<string, unknown>;
    const id = cleanSingleLine(p.id, 64);
    const name = cleanSingleLine(p.name, 60);
    if (!id || !name) continue;

    const hard_constraints = Array.isArray(p.hard_constraints)
      ? cleanStringArray(p.hard_constraints, 10, 40)
      : typeof p.hard_constraints === "string"
        ? cleanSingleLine(p.hard_constraints, 120)
        : null;

    const soft_prefs: Profile["soft_prefs"] = Array.isArray(p.soft_prefs)
      ? cleanStringArray(p.soft_prefs, 12, 40)
      : p.soft_prefs && typeof p.soft_prefs === "object"
        ? (p.soft_prefs as Record<string, unknown>)
        : typeof p.soft_prefs === "string"
          ? cleanSingleLine(p.soft_prefs, 200)
          : null;

    out.push({
      id,
      ...(typeof p.slug === "string" ? { slug: cleanSingleLine(p.slug, 48) } : {}),
      name,
      avatar_emoji: cleanSingleLine(p.avatar_emoji, 12, "🍽️"),
      hard_constraints,
      halal_tier:
        typeof p.halal_tier === "string" ? cleanSingleLine(p.halal_tier, 48) || null : null,
      soft_prefs,
      ...(typeof p.role_label === "string"
        ? { role_label: cleanSingleLine(p.role_label, 40) }
        : {}),
    });
  }
  return out;
}

export function sanitizeTrigger(raw: unknown): DecideTrigger {
  if (raw === "anything_lah" || raw === "consensus" || raw === "tie_breaker") {
    return raw;
  }
  return "tie_breaker";
}

export function validateDecidePayload(
  data: Record<string, unknown>
): PayloadValidationResult<ValidatedDecidePayload> {
  const rawOptions = data.options ?? data.stalls;
  if (rawOptions !== undefined && !Array.isArray(rawOptions)) {
    return { ok: false, status: 400, error: "options must be an array of venue objects." };
  }
  if (data.votes !== undefined && !Array.isArray(data.votes)) {
    return { ok: false, status: 400, error: "votes must be an array." };
  }
  if (data.profiles !== undefined && !Array.isArray(data.profiles)) {
    return { ok: false, status: 400, error: "profiles must be an array." };
  }

  const pollId =
    typeof data.pollId === "string" ? cleanSingleLine(data.pollId, 80) || undefined : undefined;

  return {
    ok: true,
    value: {
      ...(pollId ? { pollId } : {}),
      options: sanitizeVenueOptions(rawOptions),
      votes: sanitizePollVotes(data.votes),
      constraints: sanitizeActiveConstraints(data.constraints),
      profiles: sanitizeProfiles(data.profiles),
      trigger: sanitizeTrigger(data.trigger),
    },
  };
}

export function validateMidpointPayload(
  data: Record<string, unknown>
): PayloadValidationResult<ValidatedMidpointPayload> {
  if (data.stations !== undefined && !Array.isArray(data.stations)) {
    return { ok: false, status: 400, error: "stations must be an array of strings." };
  }
  if (data.locations !== undefined && !Array.isArray(data.locations)) {
    return { ok: false, status: 400, error: "locations must be an array of strings." };
  }
  if (data.messages !== undefined && !Array.isArray(data.messages)) {
    return { ok: false, status: 400, error: "messages must be an array of message objects." };
  }

  const stations = sanitizeStringList(data.stations, 20, 120);
  const locations = sanitizeStringList(data.locations, 20, 120);
  const messages = sanitizeMessages(data.messages)
    .filter((msg) => msg.message_type === "text")
    .map((msg) => ({ content: msg.content, message_type: msg.message_type }));

  return {
    ok: true,
    value: {
      stations,
      locations,
      messages,
    },
  };
}
