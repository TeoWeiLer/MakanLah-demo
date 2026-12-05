import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function readRuntimeEnv(key: string): string | undefined {
  return process.env[key];
}

export function isServerSupabaseConfigured(): boolean {
  const url = readRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL") || readRuntimeEnv("SUPABASE_URL");
  const key =
    readRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY") ||
    readRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ||
    readRuntimeEnv("SUPABASE_ANON_KEY");
  return Boolean(
    url &&
      key &&
      url.startsWith("http") &&
      !url.includes("your-project-ref") &&
      !key.includes("your_supabase")
  );
}

export function getSupabaseServerClient(): SupabaseClient | null {
  if (!isServerSupabaseConfigured()) return null;
  const url = (readRuntimeEnv("NEXT_PUBLIC_SUPABASE_URL") || readRuntimeEnv("SUPABASE_URL"))!;
  const key = (
    readRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY") ||
    readRuntimeEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ||
    readRuntimeEnv("SUPABASE_ANON_KEY")
  )!;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
