import { NextResponse } from "next/server";
import { hasGeminiApiKey } from "@/lib/gemini";
import { isServerSupabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function hasGoogleMapsApiKey(): boolean {
  const key = (
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    ""
  ).trim();
  return Boolean(key && key.length > 10 && !key.includes("your_"));
}

export async function GET() {
  const hasSupabase = isServerSupabaseConfigured();
  const mode: "supabase" | "demo_local" = hasSupabase ? "supabase" : "demo_local";

  return NextResponse.json(
    {
      ok: true,
      mode,
      hasGeminiKey: hasGeminiApiKey(),
      hasSupabase,
      hasGoogleMapsKey: hasGoogleMapsApiKey(),
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
