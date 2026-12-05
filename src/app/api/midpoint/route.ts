import { NextRequest, NextResponse } from "next/server";
import {
  computeMrtMidpoint,
  detectMrtStationsFromMessages,
  type ChatMessageLike,
} from "@/lib/mrt-midpoint";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const MAX_BODY_BYTES = 64 * 1024; // 64 KB hard cap
const MAX_STATIONS = 20;
const MAX_STATION_CHARS = 120;
const MAX_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 500;

function stripControlChars(value: string): string {
  return value.replace(/[\r\n\t\x00-\x1f\x7f]+/g, " ").trim();
}

function sanitizeStationInputs(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_STATIONS; i++) {
    const item = raw[i];
    if (typeof item !== "string") continue;
    const cleaned = stripControlChars(item).slice(0, MAX_STATION_CHARS);
    if (cleaned) {
      out.push(cleaned);
    }
  }
  return out;
}

function sanitizeMessageInputs(raw: unknown): ChatMessageLike[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatMessageLike[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_MESSAGES; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.content !== "string") continue;
    const content = stripControlChars(record.content).slice(0, MAX_MESSAGE_CHARS);
    if (!content) continue;
    out.push({
      content,
      message_type: typeof record.message_type === "string" ? record.message_type : undefined,
      type: typeof record.type === "string" ? record.type : undefined,
    });
  }
  return out;
}

async function readSafeJsonObject(
  req: NextRequest
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; error: string }
> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const parsedLength = Number(contentLengthHeader);
    if (Number.isFinite(parsedLength) && parsedLength > MAX_BODY_BYTES) {
      return {
        ok: false,
        status: 413,
        error: "Request body exceeds maximum allowed size (64 KB).",
      };
    }
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return { ok: false, status: 400, error: "Unable to read request body." };
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "Request body exceeds maximum allowed size (64 KB).",
    };
  }

  if (!rawText.trim()) {
    return { ok: false, status: 400, error: "Request body must be a JSON object." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON payload." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: "Request body must be a JSON object." };
  }

  return { ok: true, data: parsed as Record<string, unknown> };
}

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "midpoint", 60, 60_000);
  if (limited) return limited;

  const clientIp = getClientIp(req);
  const parsed = await readSafeJsonObject(req);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const {
      stations: rawStations,
      locations: rawLocations,
      messages: rawMessages,
    } = parsed.data;

    if (rawStations !== undefined && !Array.isArray(rawStations)) {
      return NextResponse.json(
        { error: "stations must be an array of strings." },
        { status: 400 }
      );
    }

    if (rawLocations !== undefined && !Array.isArray(rawLocations)) {
      return NextResponse.json(
        { error: "locations must be an array of strings." },
        { status: 400 }
      );
    }

    if (rawMessages !== undefined && !Array.isArray(rawMessages)) {
      return NextResponse.json(
        { error: "messages must be an array of message objects." },
        { status: 400 }
      );
    }

    const cleanStations = [
      ...sanitizeStationInputs(rawStations),
      ...sanitizeStationInputs(rawLocations),
    ];
    const cleanMessages = sanitizeMessageInputs(rawMessages);
    const detectedFromMessages = detectMrtStationsFromMessages(cleanMessages).map(
      (station) => station.name
    );

    const result = computeMrtMidpoint([...cleanStations, ...detectedFromMessages]);

    return NextResponse.json({
      stationId: result.stationId,
      stationName: result.stationName,
      midpointStation: result.midpointStation,
      area: result.area,
      lat: result.lat,
      lng: result.lng,
      lines: result.lines,
      matchedOrigins: result.matchedOrigins,
      originDistances: result.originDistances,
      averageDistanceKm: result.averageDistanceKm,
      maxDistanceKm: result.maxDistanceKm,
      directLineCount: result.directLineCount,
      kopitiamNote: result.kopitiamNote,
      summary: result.summary,
    });
  } catch (error) {
    console.error(`[api/midpoint] Error (${clientIp}):`, error);
    return NextResponse.json(
      { error: "Failed to compute MRT midpoint." },
      { status: 500 }
    );
  }
}
