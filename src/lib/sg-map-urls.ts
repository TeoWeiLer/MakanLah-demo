export interface ResolvedStallCoords {
  lat: number;
  lng: number;
  nearestMrt: string;
}

export interface StallCoordInput {
  lat?: number;
  lng?: number;
  nearestMrt?: string;
  nearest_mrt?: string | null;
  area?: string;
  address?: string;
  name?: string;
  hawkerCentreId?: string | null;
}

interface SgLocationEntry {
  lat: number;
  lng: number;
  nearestMrt: string;
  keywords: string[];
}

export const DEFAULT_SG_COORDS: ResolvedStallCoords = {
  lat: 1.3008,
  lng: 103.8559,
  nearestMrt: "Bugis MRT",
};

// Specific Singapore stalls & hawker landmarks first, then neighbourhood zones.
const SG_LOCATION_ENTRIES: SgLocationEntry[] = [
  // Specific landmarks & seeded SG stalls
  {
    lat: 1.303,
    lng: 103.8606,
    nearestMrt: "Bugis MRT",
    keywords: ["the ramen stall", "787 north bridge"],
  },
  {
    lat: 1.2997,
    lng: 103.8543,
    nearestMrt: "Bugis MRT",
    keywords: ["bugis+", "201 victoria", "streats thai", "penyet & thai"],
  },
  {
    lat: 1.3016,
    lng: 103.8588,
    nearestMrt: "Bugis MRT",
    keywords: ["hjh maimunah", "jalan pisang"],
  },
  {
    lat: 1.2803,
    lng: 103.8448,
    nearestMrt: "Maxwell MRT",
    keywords: ["maxwell", "kadayanallur"],
  },
  {
    lat: 1.2806,
    lng: 103.8504,
    nearestMrt: "Telok Ayer MRT",
    keywords: ["lau pa sat", "raffles quay", "satay street", "best satay"],
  },
  {
    lat: 1.2794,
    lng: 103.8467,
    nearestMrt: "Telok Ayer MRT",
    keywords: ["amoy street", "amoy", "7 maxwell"],
  },
  {
    lat: 1.3082,
    lng: 103.8858,
    nearestMrt: "Dakota MRT",
    keywords: ["old airport road", "old airport", "51 old airport", "dakota"],
  },
  {
    lat: 1.2764,
    lng: 103.8439,
    nearestMrt: "Tanjong Pagar MRT",
    keywords: ["keisuke", "tras link", "orchid hotel"],
  },
  {
    lat: 1.3596,
    lng: 103.8857,
    nearestMrt: "Kovan MRT",
    keywords: ["nakhon", "hougang"],
  },
  // Neighbourhoods & MRT zones
  {
    lat: 1.3023,
    lng: 103.8594,
    nearestMrt: "Bugis MRT",
    keywords: ["kampong glam", "arab street", "haji lane", "north bridge", "sultan", "jalan besar"],
  },
  {
    lat: 1.3008,
    lng: 103.8559,
    nearestMrt: "Bugis MRT",
    keywords: ["bugis", "victoria st", "bencoolen", "rochor", "bras basah"],
  },
  {
    lat: 1.2764,
    lng: 103.8457,
    nearestMrt: "Tanjong Pagar MRT",
    keywords: ["tanjong pagar", "duxton", "craig rd", "neil rd"],
  },
  {
    lat: 1.2839,
    lng: 103.8515,
    nearestMrt: "Raffles Place MRT",
    keywords: ["raffles place", "shenton", "boat quay", "marina bay", "collyer quay"],
  },
  {
    lat: 1.2822,
    lng: 103.8485,
    nearestMrt: "Telok Ayer MRT",
    keywords: ["telok ayer", "chinatown", "outram", "club st"],
  },
  {
    lat: 1.3048,
    lng: 103.8318,
    nearestMrt: "Orchard MRT",
    keywords: ["orchard", "somerset", "dhoby ghaut", "ion", "313", "plaza sing", "takashimaya", "ngee ann"],
  },
  {
    lat: 1.2932,
    lng: 103.8522,
    nearestMrt: "City Hall MRT",
    keywords: ["city hall", "suntec", "funan", "raffles city", "esplanade", "clarke quay", "promenade", "marina square"],
  },
  {
    lat: 1.3114,
    lng: 103.8714,
    nearestMrt: "Kallang MRT",
    keywords: ["kallang", "mountbatten", "paya lebar", "geylang"],
  },
  {
    lat: 1.3533,
    lng: 103.9452,
    nearestMrt: "Tampines MRT",
    keywords: ["tampines", "pasir ris", "simei", "bedok", "east"],
  },
  {
    lat: 1.3329,
    lng: 103.7436,
    nearestMrt: "Jurong East MRT",
    keywords: ["jurong east", "jurong", "jem", "westgate", "clementi", "buona vista", "west"],
  },
  {
    lat: 1.4369,
    lng: 103.7865,
    nearestMrt: "Woodlands MRT",
    keywords: ["woodlands", "yishun", "sembawang", "admiralty", "north"],
  },
  {
    lat: 1.3513,
    lng: 103.8482,
    nearestMrt: "Bishan MRT",
    keywords: ["bishan", "ang mo kio", "amk", "toa payoh", "serangoon", "nex"],
  },
  {
    lat: 1.2806,
    lng: 103.8504,
    nearestMrt: "Raffles Place MRT",
    keywords: ["cbd"],
  },
];

function isValidSgCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 1.1 &&
    lat <= 1.5 &&
    lng >= 103.5 &&
    lng <= 104.2
  );
}

function findNearestMrtByCoords(lat: number, lng: number): string {
  let closestMrt = DEFAULT_SG_COORDS.nearestMrt;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const entry of SG_LOCATION_ENTRIES) {
    const dLat = entry.lat - lat;
    const dLng = entry.lng - lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      closestMrt = entry.nearestMrt;
    }
  }

  return closestMrt;
}

export function resolveStallCoords(stall: StallCoordInput): ResolvedStallCoords {
  const haystack = [stall.hawkerCentreId, stall.name, stall.address, stall.area]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ")
    .toLowerCase();

  const rawExplicitMrt = stall.nearestMrt ?? stall.nearest_mrt;
  const explicitMrt =
    typeof rawExplicitMrt === "string" && rawExplicitMrt.trim().length > 0
      ? rawExplicitMrt.trim()
      : null;

  if (isValidSgCoord(stall.lat, stall.lng)) {
    const lat = stall.lat;
    const lng = stall.lng as number;

    if (explicitMrt) {
      return { lat, lng, nearestMrt: explicitMrt };
    }

    const matchedByText = haystack
      ? SG_LOCATION_ENTRIES.find((entry) =>
          entry.keywords.some((kw) => haystack.includes(kw))
        )
      : undefined;

    return {
      lat,
      lng,
      nearestMrt: matchedByText?.nearestMrt ?? findNearestMrtByCoords(lat, lng),
    };
  }

  if (haystack) {
    const matched = SG_LOCATION_ENTRIES.find((entry) =>
      entry.keywords.some((kw) => haystack.includes(kw))
    );
    if (matched) {
      return {
        lat: matched.lat,
        lng: matched.lng,
        nearestMrt: explicitMrt ?? matched.nearestMrt,
      };
    }
  }

  return {
    ...DEFAULT_SG_COORDS,
    nearestMrt: explicitMrt ?? DEFAULT_SG_COORDS.nearestMrt,
  };
}

export function buildWalkingDirectionsUrl(
  destName: string,
  lat: number,
  lng: number,
  originMrt?: string
): string {
  const safeName = (destName || "Singapore").trim().slice(0, 120) || "Singapore";
  const hasCoords = isValidSgCoord(lat, lng);

  const params = new URLSearchParams({
    api: "1",
    destination: hasCoords
      ? `${lat.toFixed(6)},${lng.toFixed(6)}`
      : `${safeName}, Singapore`,
    travelmode: "walking",
  });

  if (typeof originMrt === "string" && originMrt.trim().length > 0) {
    params.set("origin", `${originMrt.trim().slice(0, 80)}, Singapore`);
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildStreetViewUrl(lat: number, lng: number): string {
  const safeLat = isValidSgCoord(lat, lng) ? lat : DEFAULT_SG_COORDS.lat;
  const safeLng = isValidSgCoord(lat, lng) ? lng : DEFAULT_SG_COORDS.lng;
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${safeLat.toFixed(6)},${safeLng.toFixed(6)}`;
}

export function buildGoogleMapsPlaceUrl(
  destName: string,
  address?: string,
  lat?: number,
  lng?: number
): string {
  const safeName = (destName || "Singapore").trim().slice(0, 100);
  const safeAddress = (address || "").trim().slice(0, 120);
  if (safeName && safeAddress) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${safeName}, ${safeAddress}, Singapore`
    )}`;
  }
  if (isValidSgCoord(lat, lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${(lng as number).toFixed(6)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    safeName ? `${safeName}, Singapore` : "Singapore"
  )}`;
}
