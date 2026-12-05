import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;
let runtimeSupabaseUrl = "";
let runtimeSupabaseAnonKey = "";

function isValidSupabaseConfig(url?: string, key?: string): boolean {
  const cleanUrl = (url || "").trim();
  const cleanKey = (key || "").trim();
  return Boolean(
    cleanUrl &&
      cleanKey &&
      cleanUrl.startsWith("http") &&
      !cleanUrl.includes("your-project-ref") &&
      !cleanKey.includes("your_supabase")
  );
}

function resolveSupabaseCredentials(): { url: string; key: string } {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    runtimeSupabaseUrl ||
    ""
  ).trim();
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    runtimeSupabaseAnonKey ||
    ""
  ).trim();
  return { url, key };
}

export function configureSupabaseRuntime(
  url?: string,
  anonKey?: string
): boolean {
  const cleanUrl = (url || "").trim();
  const cleanKey = (anonKey || "").trim();
  if (!isValidSupabaseConfig(cleanUrl, cleanKey)) {
    return isSupabaseConfigured();
  }
  const changed =
    runtimeSupabaseUrl !== cleanUrl || runtimeSupabaseAnonKey !== cleanKey;
  runtimeSupabaseUrl = cleanUrl;
  runtimeSupabaseAnonKey = cleanKey;
  if (changed && !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    browserClient = null;
  }
  return true;
}

export function isSupabaseConfigured(): boolean {
  const { url, key } = resolveSupabaseCredentials();
  return isValidSupabaseConfig(url, key);
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const { url, key } = resolveSupabaseCredentials();
  if (!isValidSupabaseConfig(url, key)) return null;
  if (!browserClient) {
    browserClient = createClient(url, key, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return browserClient;
}
