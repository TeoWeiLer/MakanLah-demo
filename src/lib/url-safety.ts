const TRUSTED_MAPS_HOSTS = new Set([
  "www.google.com",
  "google.com",
  "maps.google.com",
  "maps.app.goo.gl",
  "goo.gl",
]);

export function buildFallbackMapsUri(query: string): string {
  const safeQuery = (query || "Singapore").trim().slice(0, 140) || "Singapore";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(safeQuery)}`;
}

export function sanitizeMapsUri(rawUri: unknown, fallbackQuery = "Singapore"): string {
  if (typeof rawUri !== "string" || rawUri.trim().length === 0) {
    return buildFallbackMapsUri(fallbackQuery);
  }
  try {
    const parsed = new URL(rawUri.trim());
    if (parsed.protocol !== "https:") {
      return buildFallbackMapsUri(fallbackQuery);
    }
    const host = parsed.hostname.toLowerCase();
    if (!TRUSTED_MAPS_HOSTS.has(host)) {
      return buildFallbackMapsUri(fallbackQuery);
    }
    return parsed.toString();
  } catch {
    return buildFallbackMapsUri(fallbackQuery);
  }
}

export function sanitizeHttpsUri(rawUri: unknown): string | null {
  if (typeof rawUri !== "string" || rawUri.trim().length === 0) {
    return null;
  }
  try {
    const parsed = new URL(rawUri.trim());
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}
