import { NextRequest, NextResponse } from "next/server";

interface Bucket {
  timestamps: number[];
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 60;
const MAX_TRACKED_KEYS = 2_000;

const buckets = new Map<string, Bucket>();
let lastPruneAt = Date.now();

function pruneExpiredBuckets(now: number, windowMs: number) {
  if (now - lastPruneAt < windowMs && buckets.size < MAX_TRACKED_KEYS) return;
  lastPruneAt = now;
  const cutoff = now - windowMs;
  for (const [key, bucket] of buckets.entries()) {
    const active = bucket.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "local";
}

export function checkRateLimit(
  req: NextRequest,
  scope = "ai",
  maxRequests = DEFAULT_MAX_REQUESTS,
  windowMs = DEFAULT_WINDOW_MS
): NextResponse | null {
  const now = Date.now();
  pruneExpiredBuckets(now, windowMs);

  const key = `${scope}:${getClientIp(req)}`;
  const cutoff = now - windowMs;
  const existing = buckets.get(key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((ts) => ts > cutoff);

  if (existing.timestamps.length >= maxRequests) {
    const oldest = existing.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, existing);
    return NextResponse.json(
      { error: "Too many requests. Please pause a moment before trying again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSeconds),
        },
      }
    );
  }

  existing.timestamps.push(now);
  buckets.set(key, existing);
  return null;
}
