import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function cleanPublicEnv(raw: string | undefined, placeholderMarker?: string): string {
  const value = (raw || "").trim();
  if (!value) return "";
  if (placeholderMarker && value.includes(placeholderMarker)) return "";
  return value;
}

/**
 * Runtime browser-safe public configuration for Cloud Run deployments
 * where NEXT_PUBLIC_* env vars are injected at container runtime rather than docker build time.
 * NEVER expose server-only secrets (GEMINI_API_KEY, SUPABASE_SERVICE_ROLE_KEY, etc.).
 */
function readRuntimeEnv(key: string): string | undefined {
  return process.env[key];
}

export async function GET() {
  const googleMapsApiKey = cleanPublicEnv(
    readRuntimeEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY") || readRuntimeEnv("GOOGLE_MAPS_API_KEY"),
    "your_"
  );
  const supabaseUrl = cleanPublicEnv(
    readRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL") || readRuntimeEnv("SUPABASE_URL"),
    "your-project-ref"
  );
  const supabaseAnonKey = cleanPublicEnv(
    readRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") || readRuntimeEnv("SUPABASE_ANON_KEY"),
    "your_supabase"
  );

  return NextResponse.json(
    {
      googleMapsApiKey,
      supabaseUrl,
      supabaseAnonKey,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
