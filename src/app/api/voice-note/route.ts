import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { analyzeVoiceNote } from "@/lib/voice-note";

const MAX_VOICE_BODY_BYTES = 2 * 1024 * 1024; // 2 MB hard cap
const MAX_BASE64_CHARS = 1_850_000;

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
]);

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function normalizeAudioMime(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const baseMime = raw.split(";")[0]?.trim().toLowerCase() || "";
  return ALLOWED_AUDIO_MIMES.has(baseMime) ? baseMime : null;
}

type JsonBodyParseResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: 400 | 413; error: string };

async function readVoiceJsonBody(req: NextRequest): Promise<JsonBodyParseResult> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_VOICE_BODY_BYTES) {
      return {
        ok: false,
        status: 413,
        error: "Voice note payload exceeds the 2 MB limit.",
      };
    }
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return { ok: false, status: 400, error: "Unable to read request body." };
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_VOICE_BODY_BYTES) {
    return {
      ok: false,
      status: 413,
      error: "Voice note payload exceeds the 2 MB limit.",
    };
  }

  if (rawText.trim().length === 0) {
    return { ok: false, status: 400, error: "Request body cannot be empty." };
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

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, "voice-note", 30, 60_000);
  if (limited) return limited;

  const parsed = await readVoiceJsonBody(req);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const data = parsed.data;
    const rawAudio = data.audioBase64;
    const rawDemoTranscript = data.demoTranscript;

    let cleanAudioBase64: string | undefined;
    let cleanMimeType: string | undefined;

    if (rawAudio !== undefined && rawAudio !== null) {
      if (typeof rawAudio !== "string") {
        return NextResponse.json(
          { error: "audioBase64 must be a base64-encoded string." },
          { status: 400 }
        );
      }

      const stripped = rawAudio.replace(/\s+/g, "");
      if (
        stripped.length < 8 ||
        stripped.length > MAX_BASE64_CHARS ||
        !BASE64_RE.test(stripped)
      ) {
        return NextResponse.json(
          { error: "Invalid or empty audioBase64 payload." },
          { status: 400 }
        );
      }

      const normalizedMime = normalizeAudioMime(data.mimeType);
      if (!normalizedMime) {
        return NextResponse.json(
          {
            error:
              "Unsupported audio mimeType. Allowed: audio/webm, audio/mp4, audio/mpeg, audio/ogg, audio/wav.",
          },
          { status: 400 }
        );
      }

      cleanAudioBase64 = stripped;
      cleanMimeType = normalizedMime;
    }

    let cleanDemoTranscript: string | undefined;
    if (
      typeof rawDemoTranscript === "string" &&
      rawDemoTranscript.trim().length > 0
    ) {
      cleanDemoTranscript = rawDemoTranscript
        .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+/g, "")
        .trim()
        .slice(0, 500);
    }

    if (!cleanAudioBase64 && !cleanDemoTranscript) {
      return NextResponse.json(
        {
          error:
            "Provide a valid audioBase64 + mimeType or a demoTranscript.",
        },
        { status: 400 }
      );
    }

    const senderName =
      typeof data.senderName === "string" && data.senderName.trim()
        ? data.senderName
            .replace(/[\r\n\t\x00-\x1f\x7f]+/g, " ")
            .trim()
            .slice(0, 40)
        : "Guest";

    const result = await analyzeVoiceNote({
      audioBase64: cleanAudioBase64,
      mimeType: cleanMimeType,
      senderName,
      demoTranscript: cleanDemoTranscript,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/voice-note] Error:", error);
    return NextResponse.json(
      { error: "Failed to process voice note." },
      { status: 500 }
    );
  }
}
