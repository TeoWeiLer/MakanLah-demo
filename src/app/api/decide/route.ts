import { NextRequest, NextResponse } from "next/server";
import {
  decideWinningVenue,
  type DecideConstraints,
  type DecideTrigger,
  type DecideVenueOption,
  type DecideVote,
} from "@/lib/decide";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Profile, VoteType } from "@/types/makanlah";

const MAX_BODY_BYTES = 65_536; // 64 KB cap

const VALID_TRIGGERS = new Set<DecideTrigger>([
  "tie_breaker",
  "anything_lah",
  "consensus",
]);

function isValidVoteValue(value: unknown): value is VoteType | "nope" {
  return (
    value === "yes" ||
    value === "no" ||
    value === "love" ||
    value === "nope"
  );
}

async function readSafeJsonBody(
  req: NextRequest
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; error: string }
> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      return {
        ok: false,
        status: 413,
        error: "Request payload exceeds 64 KB limit.",
      };
    }
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return { ok: false, status: 400, error: "Failed to read request body." };
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "Request payload exceeds 64 KB limit.",
    };
  }

  if (!rawText.trim()) {
    return { ok: false, status: 400, error: "Request body is required." };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 400,
        error: "Request body must be a JSON object.",
      };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON request body." };
  }
}

function sanitizeTrigger(raw: unknown): DecideTrigger {
  if (typeof raw === "string" && VALID_TRIGGERS.has(raw as DecideTrigger)) {
    return raw as DecideTrigger;
  }
  return "tie_breaker";
}

function sanitizeOptions(raw: unknown): DecideVenueOption[] {
  if (!Array.isArray(raw)) return [];
  const out: DecideVenueOption[] = [];

  for (const item of raw.slice(0, 25)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim().slice(0, 120) : "";
    const name =
      typeof obj.name === "string" ? obj.name.trim().slice(0, 140) : "";
    if (!id || !name) continue;

    const badgeRaw = obj.badge_type;
    const badge_type =
      badgeRaw === "muis_verified" ||
      badgeRaw === "mixed_hawker" ||
      badgeRaw === "maps_grounded"
        ? badgeRaw
        : "maps_grounded";

    out.push({
      ...(obj as unknown as DecideVenueOption),
      id,
      name,
      badge_type,
      badge_label:
        typeof obj.badge_label === "string"
          ? obj.badge_label.trim().slice(0, 80)
          : badge_type === "muis_verified"
            ? "Halal · MUIS Certified"
            : badge_type === "mixed_hawker"
              ? "Mixed-Group Hawker"
              : "Verified",
      address:
        typeof obj.address === "string"
          ? obj.address.trim().slice(0, 220)
          : "Singapore",
      lat: typeof obj.lat === "number" && Number.isFinite(obj.lat) ? obj.lat : 1.3008,
      lng: typeof obj.lng === "number" && Number.isFinite(obj.lng) ? obj.lng : 103.8559,
      cuisine:
        typeof obj.cuisine === "string"
          ? obj.cuisine.trim().slice(0, 80)
          : "Singapore Dining",
      price_signal:
        typeof obj.price_signal === "string" && obj.price_signal.trim()
          ? obj.price_signal.trim().slice(0, 50)
          : typeof obj.price_tier === "string" && obj.price_tier.trim()
            ? obj.price_tier.trim().slice(0, 50)
            : "$12–$20 / pax",
      opening_hours:
        typeof obj.opening_hours === "string"
          ? obj.opening_hours.trim().slice(0, 100)
          : "Open daily",
      vibe_tags: Array.isArray(obj.vibe_tags)
        ? obj.vibe_tags
            .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
            .map((t) => t.trim().slice(0, 40))
            .slice(0, 10)
        : [],
      why_it_works:
        typeof obj.why_it_works === "string"
          ? obj.why_it_works.trim().slice(0, 280)
          : "",
      maps_url:
        typeof obj.maps_url === "string" ? obj.maps_url.trim().slice(0, 500) : "",
    });
  }

  return out;
}

function sanitizeVotes(raw: unknown): DecideVote[] {
  if (!Array.isArray(raw)) return [];
  const out: DecideVote[] = [];

  for (const item of raw.slice(0, 200)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const option_id =
      typeof obj.option_id === "string" ? obj.option_id.trim().slice(0, 120) : "";
    const user_id =
      typeof obj.user_id === "string" ? obj.user_id.trim().slice(0, 120) : "";
    const vote = obj.vote;
    if (!option_id || !user_id || !isValidVoteValue(vote)) continue;

    out.push({
      id: typeof obj.id === "string" ? obj.id.slice(0, 120) : undefined,
      poll_id:
        typeof obj.poll_id === "string" ? obj.poll_id.trim().slice(0, 120) : undefined,
      option_id,
      user_id,
      vote,
    });
  }

  return out;
}

function sanitizeProfiles(raw: unknown): Profile[] {
  if (!Array.isArray(raw)) return [];
  const out: Profile[] = [];

  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim().slice(0, 120) : "";
    const name = typeof obj.name === "string" ? obj.name.trim().slice(0, 60) : "";
    if (!id || !name) continue;

    out.push({
      id,
      slug: typeof obj.slug === "string" ? obj.slug.trim().slice(0, 60) : undefined,
      name,
      avatar_emoji:
        typeof obj.avatar_emoji === "string"
          ? obj.avatar_emoji.trim().slice(0, 8)
          : "🍽️",
      hard_constraints:
        (obj.hard_constraints as Profile["hard_constraints"]) ?? null,
      halal_tier:
        typeof obj.halal_tier === "string"
          ? obj.halal_tier.trim().slice(0, 40)
          : null,
      soft_prefs: (obj.soft_prefs as Profile["soft_prefs"]) ?? null,
      role_label:
        typeof obj.role_label === "string"
          ? obj.role_label.trim().slice(0, 40)
          : undefined,
    });
  }

  return out;
}

function sanitizeConstraints(raw: unknown): DecideConstraints | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const hard_constraints = Array.isArray(obj.hard_constraints)
    ? obj.hard_constraints
        .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
        .map((c) => c.trim().slice(0, 40))
        .slice(0, 16)
    : [];

  const vetoed_cuisines = Array.isArray(obj.vetoed_cuisines)
    ? obj.vetoed_cuisines
        .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
        .map((c) => c.trim().slice(0, 40))
        .slice(0, 16)
    : [];

  const desired_vibes = Array.isArray(obj.desired_vibes)
    ? obj.desired_vibes
        .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
        .map((c) => c.trim().slice(0, 40))
        .slice(0, 16)
    : [];

  const budgetRaw = obj.budget_max_sgd;
  const budget_max_sgd =
    typeof budgetRaw === "number" &&
    Number.isFinite(budgetRaw) &&
    budgetRaw >= 5 &&
    budgetRaw <= 500
      ? Math.round(budgetRaw)
      : null;

  const vegModeRaw = obj.vegetarian_mode;
  const vegetarian_mode =
    vegModeRaw === "none" ||
    vegModeRaw === "veg_options" ||
    vegModeRaw === "fully_vegetarian"
      ? vegModeRaw
      : undefined;

  return {
    hard_constraints,
    location_anchor:
      typeof obj.location_anchor === "string" && obj.location_anchor.trim()
        ? obj.location_anchor.trim().slice(0, 80)
        : null,
    budget_max_sgd,
    vetoed_cuisines,
    desired_vibes,
    passive_loop_detected: Boolean(obj.passive_loop_detected),
    needs_vegetarian:
      typeof obj.needs_vegetarian === "boolean"
        ? obj.needs_vegetarian
        : undefined,
    vegetarian_mode,
    require_muis_halal:
      typeof obj.require_muis_halal === "boolean"
        ? obj.require_muis_halal
        : undefined,
    require_vegetarian:
      typeof obj.require_vegetarian === "boolean"
        ? obj.require_vegetarian
        : undefined,
  };
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "decide", 30, 60_000);
  if (limited) return limited;

  const parsed = await readSafeJsonBody(req);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.status }
    );
  }

  try {
    const body = parsed.data;
    const pollId =
      typeof body.pollId === "string" && body.pollId.trim()
        ? body.pollId.trim().slice(0, 120)
        : undefined;
    const trigger = sanitizeTrigger(body.trigger);
    let options = sanitizeOptions(body.options);
    let votes = sanitizeVotes(body.votes);
    const constraints = sanitizeConstraints(body.constraints);
    const profiles = sanitizeProfiles(body.profiles);

    const supabase = getSupabaseServerClient();

    // If pollId is supplied and caller omitted options or votes, hydrate from Supabase
    if (supabase && pollId && (options.length === 0 || votes.length === 0)) {
      const [pollRes, votesRes] = await Promise.all([
        options.length === 0
          ? supabase.from("polls").select("options").eq("id", pollId).single()
          : Promise.resolve({ data: null, error: null }),
        votes.length === 0
          ? supabase.from("poll_votes").select("*").eq("poll_id", pollId)
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (
        options.length === 0 &&
        !pollRes.error &&
        pollRes.data &&
        Array.isArray((pollRes.data as Record<string, unknown>).options)
      ) {
        options = sanitizeOptions(
          (pollRes.data as Record<string, unknown>).options
        );
      }

      if (
        votes.length === 0 &&
        !votesRes.error &&
        Array.isArray(votesRes.data)
      ) {
        votes = sanitizeVotes(votesRes.data);
      }
    }

    const result = await decideWinningVenue({
      options,
      votes,
      constraints,
      profiles,
      trigger,
    });

    if (supabase && pollId) {
      const updateRes = await supabase
        .from("polls")
        .update({
          winning_option_id: result.winningOptionId,
          status: "decided",
        })
        .eq("id", pollId);

      if (updateRes.error) {
        // Fallback if schema check constraint only permits 'consensus' or omits winning_option_id
        const fallbackStatusRes = await supabase
          .from("polls")
          .update({
            winning_option_id: result.winningOptionId,
            status: "consensus",
          })
          .eq("id", pollId);

        if (fallbackStatusRes.error) {
          await supabase
            .from("polls")
            .update({ status: "consensus" })
            .eq("id", pollId);
        }
      }
    }

    return NextResponse.json({
      ...result,
      pollId: pollId ?? null,
      status: "decided",
    });
  } catch (error) {
    console.error("[/api/decide] Error:", error);
    return NextResponse.json(
      { error: "Failed to decide winning venue." },
      { status: 500 }
    );
  }
}
