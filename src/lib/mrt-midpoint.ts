export type MrtLineCode = "NSL" | "EWL" | "NEL" | "CCL" | "DTL" | "TEL";

export interface MrtLineMeta {
  code: MrtLineCode;
  name: string;
  color: string;
  bgTint: string;
  textColor: string;
}

export const MRT_LINE_META: Record<MrtLineCode, MrtLineMeta> = {
  NSL: {
    code: "NSL",
    name: "North-South Line",
    color: "#D42E12",
    bgTint: "#FDECE8",
    textColor: "#A61E07",
  },
  EWL: {
    code: "EWL",
    name: "East-West Line",
    color: "#009645",
    bgTint: "#E7F7EE",
    textColor: "#006D32",
  },
  NEL: {
    code: "NEL",
    name: "North East Line",
    color: "#9900AA",
    bgTint: "#F7E8FA",
    textColor: "#750082",
  },
  CCL: {
    code: "CCL",
    name: "Circle Line",
    color: "#FA9E0D",
    bgTint: "#FFF5E5",
    textColor: "#9A5B00",
  },
  DTL: {
    code: "DTL",
    name: "Downtown Line",
    color: "#005EC4",
    bgTint: "#E8F1FC",
    textColor: "#004591",
  },
  TEL: {
    code: "TEL",
    name: "Thomson-East Coast Line",
    color: "#9D5B25",
    bgTint: "#F7EFE8",
    textColor: "#744017",
  },
};

export interface MrtStation {
  id: string;
  name: string;
  areaName: string;
  lat: number;
  lng: number;
  lines: readonly MrtLineCode[];
  isInterchange: boolean;
  isCentralHub: boolean;
  aliases: readonly string[];
}

export interface MrtOriginDistance {
  stationId: string;
  stationName: string;
  distanceKm: number;
  estimatedTransitMins: number;
  directLine: boolean;
  sharedLines: MrtLineCode[];
}

export interface MrtMidpointResult {
  stationId: string;
  stationName: string;
  midpointStation: string;
  area: string;
  lat: number;
  lng: number;
  matchedOrigins: string[];
  originDistances: MrtOriginDistance[];
  averageDistanceKm: number;
  maxDistanceKm: number;
  directLineCount: number;
  kopitiamNote: string;
  summary: string;
  lines: MrtLineCode[];
}

export const MRT_STATIONS: readonly MrtStation[] = [
  {
    id: "jurong-east",
    name: "Jurong East",
    areaName: "Jurong East",
    lat: 1.3332,
    lng: 103.7422,
    lines: ["NSL", "EWL"],
    isInterchange: true,
    isCentralHub: false,
    aliases: ["jurong east", "jurong", "westgate", "jem", "imm", "boon lay", "lakeside"],
  },
  {
    id: "tampines",
    name: "Tampines",
    areaName: "Tampines",
    lat: 1.3533,
    lng: 103.9452,
    lines: ["EWL", "DTL"],
    isInterchange: true,
    isCentralHub: false,
    aliases: ["tampines", "tamp", "pasir ris", "simei", "changi", "expo"],
  },
  {
    id: "woodlands",
    name: "Woodlands",
    areaName: "Woodlands",
    lat: 1.4369,
    lng: 103.7865,
    lines: ["NSL", "TEL"],
    isInterchange: true,
    isCentralHub: false,
    aliases: ["woodlands", "causeway point", "admiralty", "marsiling", "sembawang"],
  },
  {
    id: "bugis",
    name: "Bugis",
    areaName: "Bugis",
    lat: 1.3005,
    lng: 103.8559,
    lines: ["EWL", "DTL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: [
      "bugis",
      "bugis junction",
      "kampong glam",
      "arab street",
      "arab st",
      "haji lane",
      "victoria street",
      "rochor",
    ],
  },
  {
    id: "dhoby-ghaut",
    name: "Dhoby Ghaut",
    areaName: "Dhoby Ghaut",
    lat: 1.2989,
    lng: 103.8456,
    lines: ["NSL", "NEL", "CCL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: ["dhoby ghaut", "dhoby", "plaza singapura", "plaza sing", "bras basah", "bencoolen", "smu"],
  },
  {
    id: "city-hall",
    name: "City Hall",
    areaName: "City Hall",
    lat: 1.2932,
    lng: 103.852,
    lines: ["NSL", "EWL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: ["city hall", "raffles city", "funan", "suntec", "esplanade", "clarke quay"],
  },
  {
    id: "raffles-place",
    name: "Raffles Place",
    areaName: "Raffles Place",
    lat: 1.2839,
    lng: 103.8515,
    lines: ["NSL", "EWL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: [
      "raffles place",
      "one raffles place",
      "cbd",
      "lau pa sat",
      "boat quay",
      "collyer quay",
      "mbfc",
    ],
  },
  {
    id: "tanjong-pagar",
    name: "Tanjong Pagar",
    areaName: "Tanjong Pagar",
    lat: 1.2764,
    lng: 103.8457,
    lines: ["EWL"],
    isInterchange: false,
    isCentralHub: true,
    aliases: ["tanjong pagar", "amoy street", "amoy", "telok ayer", "duxton", "guoco tower"],
  },
  {
    id: "outram-park",
    name: "Outram Park",
    areaName: "Outram Park",
    lat: 1.2802,
    lng: 103.8394,
    lines: ["EWL", "NEL", "TEL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: ["outram park", "outram", "tiong bahru", "keong saik", "sgh", "cantonment"],
  },
  {
    id: "serangoon",
    name: "Serangoon",
    areaName: "Serangoon",
    lat: 1.3497,
    lng: 103.8736,
    lines: ["NEL", "CCL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: ["serangoon", "nex", "kovan", "hougang", "lorong chuan", "bartley"],
  },
  {
    id: "bishan",
    name: "Bishan",
    areaName: "Bishan",
    lat: 1.3508,
    lng: 103.8481,
    lines: ["NSL", "CCL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: ["bishan", "junction 8", "marymount", "sin ming", "bright hill"],
  },
  {
    id: "paya-lebar",
    name: "Paya Lebar",
    areaName: "Paya Lebar",
    lat: 1.3181,
    lng: 103.8931,
    lines: ["EWL", "CCL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: [
      "paya lebar",
      "plq",
      "old airport road",
      "old airport",
      "dakota",
      "geylang",
      "eunos",
      "aljunied",
      "kallang",
      "katong",
      "joo chiat",
    ],
  },
  {
    id: "orchard",
    name: "Orchard",
    areaName: "Orchard",
    lat: 1.304,
    lng: 103.8318,
    lines: ["NSL", "TEL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: [
      "orchard road",
      "orchard",
      "ion orchard",
      "313 somerset",
      "somerset",
      "takashimaya",
      "ngee ann city",
      "newton",
      "great world",
    ],
  },
  {
    id: "chinatown",
    name: "Chinatown",
    areaName: "Chinatown",
    lat: 1.2844,
    lng: 103.8438,
    lines: ["NEL", "DTL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: ["chinatown", "people's park", "peoples park", "smith street", "pagoda street", "hong lim"],
  },
  {
    id: "maxwell",
    name: "Maxwell",
    areaName: "Maxwell",
    lat: 1.2805,
    lng: 103.8439,
    lines: ["TEL"],
    isInterchange: false,
    isCentralHub: true,
    aliases: ["maxwell food centre", "maxwell road", "maxwell", "ann siang", "club street"],
  },
  {
    id: "harbourfront",
    name: "HarbourFront",
    areaName: "HarbourFront",
    lat: 1.2654,
    lng: 103.8222,
    lines: ["NEL", "CCL"],
    isInterchange: true,
    isCentralHub: false,
    aliases: [
      "harbourfront",
      "harbour front",
      "vivocity",
      "vivo",
      "sentosa",
      "telok blangah",
      "pasir panjang",
      "labrador",
    ],
  },
  {
    id: "clementi",
    name: "Clementi",
    areaName: "Clementi",
    lat: 1.3151,
    lng: 103.7652,
    lines: ["EWL"],
    isInterchange: false,
    isCentralHub: false,
    aliases: ["clementi", "west coast", "bukit batok", "bukit timah", "beauty world", "sunset way"],
  },
  {
    id: "bedok",
    name: "Bedok",
    areaName: "Bedok",
    lat: 1.324,
    lng: 103.93,
    lines: ["EWL"],
    isInterchange: false,
    isCentralHub: false,
    aliases: [
      "bedok mall",
      "bedok",
      "kembangan",
      "tanah merah",
      "siglap",
      "east coast",
      "marine parade",
      "changi business park",
    ],
  },
  {
    id: "yishun",
    name: "Yishun",
    areaName: "Yishun",
    lat: 1.4294,
    lng: 103.835,
    lines: ["NSL"],
    isInterchange: false,
    isCentralHub: false,
    aliases: ["yishun", "northpoint", "khatib", "canberra", "chong pang"],
  },
  {
    id: "punggol",
    name: "Punggol",
    areaName: "Punggol",
    lat: 1.4052,
    lng: 103.9023,
    lines: ["NEL"],
    isInterchange: false,
    isCentralHub: false,
    aliases: ["punggol coast", "punggol", "waterway point"],
  },
  {
    id: "sengkang",
    name: "Sengkang",
    areaName: "Sengkang",
    lat: 1.3917,
    lng: 103.8955,
    lines: ["NEL"],
    isInterchange: false,
    isCentralHub: false,
    aliases: ["sengkang", "compass one", "buangkok", "fernvale", "anchorvale"],
  },
  {
    id: "buona-vista",
    name: "Buona Vista",
    areaName: "Buona Vista",
    lat: 1.3072,
    lng: 103.79,
    lines: ["EWL", "CCL"],
    isInterchange: true,
    isCentralHub: false,
    aliases: [
      "buona vista",
      "star vista",
      "one-north",
      "one north",
      "kent ridge",
      "nus",
      "holland village",
      "holland v",
      "dover",
      "commonwealth",
      "queenstown",
    ],
  },
  {
    id: "ang-mo-kio",
    name: "Ang Mo Kio",
    areaName: "Ang Mo Kio",
    lat: 1.37,
    lng: 103.8496,
    lines: ["NSL"],
    isInterchange: false,
    isCentralHub: false,
    aliases: ["ang mo kio", "amk hub", "amk", "yio chu kang", "mayflower"],
  },
  {
    id: "toa-payoh",
    name: "Toa Payoh",
    areaName: "Toa Payoh",
    lat: 1.3326,
    lng: 103.8475,
    lines: ["NSL"],
    isInterchange: false,
    isCentralHub: true,
    aliases: ["toa payoh", "tpy", "hdb hub", "braddell", "novena", "balestier", "caldecott"],
  },
  {
    id: "marina-bay",
    name: "Marina Bay",
    areaName: "Marina Bay",
    lat: 1.2764,
    lng: 103.8546,
    lines: ["NSL", "CCL", "TEL"],
    isInterchange: true,
    isCentralHub: true,
    aliases: [
      "marina bay sands",
      "marina bay",
      "mbs",
      "bayfront",
      "gardens by the bay",
      "downtown",
      "shenton way",
    ],
  },
] as const;

const DEFAULT_HUB: MrtStation = MRT_STATIONS.find((s) => s.id === "bugis") ?? MRT_STATIONS[0];
const INTERCHANGE_CANDIDATES: readonly MrtStation[] = MRT_STATIONS.filter((s) => s.isInterchange);
const STATION_BY_ID = new Map<string, MrtStation>(MRT_STATIONS.map((s) => [s.id, s]));

interface CompiledAlias {
  station: MrtStation;
  aliasLength: number;
  regex: RegExp;
}

function escapeRegexLiteral(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Pre-compile longest aliases first to avoid partial/overlapping false matches
const COMPILED_ALIASES: readonly CompiledAlias[] = MRT_STATIONS.flatMap((station) =>
  station.aliases.map((alias) => ({
    station,
    aliasLength: alias.length,
    regex: new RegExp(`\\b${escapeRegexLiteral(alias)}\\b`, "gi"),
  }))
).sort((a, b) => b.aliasLength - a.aliasLength);

const MAX_INPUT_STRINGS = 40;
const MAX_INPUT_CHARS = 500;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

function getSharedLines(origin: MrtStation, target: MrtStation): MrtLineCode[] {
  return origin.lines.filter((line) => target.lines.includes(line));
}

function sharesDirectLine(origin: MrtStation, target: MrtStation): boolean {
  return origin.lines.some((line) => target.lines.includes(line));
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function computeOriginDistance(origin: MrtStation, target: MrtStation): MrtOriginDistance {
  const sharedLines = getSharedLines(origin, target);
  const directLine = sharedLines.length > 0;
  if (origin.id === target.id) {
    return {
      stationId: origin.id,
      stationName: origin.name,
      distanceKm: 0,
      estimatedTransitMins: 0,
      directLine: true,
      sharedLines: [...origin.lines],
    };
  }

  const rawKm = haversineKm(origin.lat, origin.lng, target.lat, target.lng);
  const distanceKm = roundToOneDecimal(rawKm);
  // Rough SG MRT travel estimate: ~2.3 min/km + boarding (4m) + transfer penalty (5m)
  const estimatedTransitMins = Math.max(4, Math.round(rawKm * 2.3 + (directLine ? 4 : 9)));

  return {
    stationId: origin.id,
    stationName: origin.name,
    distanceKm,
    estimatedTransitMins,
    directLine,
    sharedLines,
  };
}

function formatOriginList(origins: string[]): string {
  if (origins.length === 0) return "";
  if (origins.length === 1) return origins[0];
  if (origins.length === 2) return `${origins[0]} & ${origins[1]}`;
  return `${origins.slice(0, -1).join(", ")} & ${origins[origins.length - 1]}`;
}

/**
 * Resolves a single MRT station by station id, exact name, or free-text alias.
 */
export function resolveMrtStation(input: string): MrtStation | null {
  if (typeof input !== "string" || input.trim().length === 0) return null;
  const trimmed = input.trim();
  const normalized = trimmed.toLowerCase().replace(/\s+mrt$/i, "").trim();

  const byId = STATION_BY_ID.get(normalized) ?? STATION_BY_ID.get(normalized.replace(/\s+/g, "-"));
  if (byId) return byId;

  const exactByName = MRT_STATIONS.find((s) => s.name.toLowerCase() === normalized);
  if (exactByName) return exactByName;

  const extracted = extractStationsFromText(trimmed);
  return extracted[0] ?? null;
}

/**
 * Extracts distinct Singapore MRT stations referenced in a free-text string,
 * preserving order of appearance and preventing overlapping alias double-matches.
 */
export function extractStationsFromText(text: string): MrtStation[] {
  if (typeof text !== "string" || text.trim().length === 0) return [];
  const bounded = text.slice(0, MAX_INPUT_CHARS);

  const claimedSpans: Array<[number, number]> = [];
  const hits: Array<{ index: number; station: MrtStation }> = [];

  for (const entry of COMPILED_ALIASES) {
    entry.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = entry.regex.exec(bounded)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const overlaps = claimedSpans.some(([s, e]) => start < e && end > s);
      if (!overlaps) {
        claimedSpans.push([start, end]);
        hits.push({ index: start, station: entry.station });
      }
    }
  }

  hits.sort((a, b) => a.index - b.index);

  const seenIds = new Set<string>();
  const uniqueStations: MrtStation[] = [];
  for (const hit of hits) {
    if (!seenIds.has(hit.station.id)) {
      seenIds.add(hit.station.id);
      uniqueStations.push(hit.station);
    }
  }
  return uniqueStations;
}

export interface ChatMessageLike {
  content: string;
  message_type?: string;
  type?: string;
}

/**
 * Spots distinct Singapore MRT stations mentioned across a list of chat messages,
 * automatically ignoring AI nudges/polls so mascot replies do not pollute origins.
 */
export function detectMrtStationsFromMessages(
  messages: ReadonlyArray<ChatMessageLike> | null | undefined
): MrtStation[] {
  if (!Array.isArray(messages) || messages.length === 0) return [];

  const seenIds = new Set<string>();
  const detected: MrtStation[] = [];

  for (let i = 0; i < messages.length && i < MAX_INPUT_STRINGS; i++) {
    const msg = messages[i];
    if (!msg || typeof msg.content !== "string") continue;

    // Skip AI nudges, polls, or system/mascot messages if typed
    if (msg.message_type && msg.message_type !== "text") continue;
    if (msg.type && msg.type !== "user") continue;

    for (const station of extractStationsFromText(msg.content)) {
      if (!seenIds.has(station.id)) {
        seenIds.add(station.id);
        detected.push(station);
      }
    }
  }

  return detected;
}

/**
 * Convenience helper returning the station names spotted in chat messages
 * (ready to pass directly to MidpointPickerSheet's `detectedStations` prop).
 */
export function detectMrtStationNamesFromMessages(
  messages: ReadonlyArray<ChatMessageLike> | null | undefined
): string[] {
  return detectMrtStationsFromMessages(messages).map((station) => station.name);
}

/**
 * Matches mentioned Singapore MRT stations / areas across an array of location
 * strings or chat utterances, computes the geographic centroid, and selects the
 * fairest central MRT interchange weighted by distance and direct MRT line reach.
 */
export function computeMrtMidpoint(locations: string[]): MrtMidpointResult {
  const safeInputs = Array.isArray(locations)
    ? locations
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .slice(0, MAX_INPUT_STRINGS)
    : [];

  const matchedStations: MrtStation[] = [];
  const seenIds = new Set<string>();

  for (const entry of safeInputs) {
    const direct = resolveMrtStation(entry);
    const stations = direct && extractStationsFromText(entry).length <= 1
      ? [direct]
      : extractStationsFromText(entry);

    for (const station of stations) {
      if (!seenIds.has(station.id)) {
        seenIds.add(station.id);
        matchedStations.push(station);
      }
    }
  }

  if (matchedStations.length === 0) {
    const lineLabel = DEFAULT_HUB.lines.join("/");
    const note = `No specific MRT stations spotted yet — defaulting to central ${DEFAULT_HUB.name} MRT (${lineLabel}). Drop your friends' MRTs (e.g. Jurong East, Tampines, CBD) and Kopi will calculate the fairest midpoint!`;
    return {
      stationId: DEFAULT_HUB.id,
      stationName: DEFAULT_HUB.name,
      midpointStation: `${DEFAULT_HUB.name} MRT`,
      area: DEFAULT_HUB.areaName,
      lat: DEFAULT_HUB.lat,
      lng: DEFAULT_HUB.lng,
      matchedOrigins: [],
      originDistances: [],
      averageDistanceKm: 0,
      maxDistanceKm: 0,
      directLineCount: 0,
      kopitiamNote: note,
      summary: note,
      lines: [...DEFAULT_HUB.lines],
    };
  }

  if (matchedStations.length === 1) {
    const only = matchedStations[0];
    const lineLabel = only.lines.join("/");
    const note = `Everyone's pointing to ${only.areaName} — anchoring near ${only.name} MRT (${lineLabel})! Drop another friend's MRT if you want a fair meet-in-the-middle interchange.`;
    return {
      stationId: only.id,
      stationName: only.name,
      midpointStation: `${only.name} MRT`,
      area: only.areaName,
      lat: only.lat,
      lng: only.lng,
      matchedOrigins: [only.name],
      originDistances: [computeOriginDistance(only, only)],
      averageDistanceKm: 0,
      maxDistanceKm: 0,
      directLineCount: 1,
      kopitiamNote: note,
      summary: note,
      lines: [...only.lines],
    };
  }

  // Compute geographic centroid of all distinct matched origins
  const centroidLat =
    matchedStations.reduce((sum, station) => sum + station.lat, 0) / matchedStations.length;
  const centroidLng =
    matchedStations.reduce((sum, station) => sum + station.lng, 0) / matchedStations.length;

  let bestStation: MrtStation = DEFAULT_HUB;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestDirectCount = 0;

  for (const candidate of INTERCHANGE_CANDIDATES) {
    const distKm = haversineKm(centroidLat, centroidLng, candidate.lat, candidate.lng);
    const directCount = matchedStations.filter((origin) => sharesDirectLine(origin, candidate)).length;
    const directShare = directCount / matchedStations.length;
    const centralBonus = candidate.isCentralHub ? 0.2 : 0;

    // Prioritize closest interchange to centroid with a modest bonus for direct MRT line reach
    const score = distKm - directShare * 1.0 - centralBonus;

    if (score < bestScore) {
      bestScore = score;
      bestStation = candidate;
      bestDirectCount = directCount;
    }
  }

  const originDistances = matchedStations.map((origin) =>
    computeOriginDistance(origin, bestStation)
  );
  const averageDistanceKm = roundToOneDecimal(
    originDistances.reduce((sum, item) => sum + item.distanceKm, 0) / originDistances.length
  );
  const maxDistanceKm = roundToOneDecimal(
    Math.max(...originDistances.map((item) => item.distanceKm))
  );

  const matchedOrigins = matchedStations.map((s) => s.name);
  const originsLabel = formatOriginList(matchedOrigins);
  const lineLabel = bestStation.lines.join("/");

  const kopitiamNote =
    bestDirectCount === matchedStations.length
      ? `Shiok! Between ${originsLabel}, ${bestStation.name} MRT (${lineLabel}) is the fairest central interchange — direct MRT line for everyone (~${averageDistanceKm} km avg) and great makan right outside.`
      : `Steady! Between ${originsLabel}, ${bestStation.name} MRT (${lineLabel}) is the fairest central interchange to meet in the middle (~${averageDistanceKm} km avg).`;

  return {
    stationId: bestStation.id,
    stationName: bestStation.name,
    midpointStation: `${bestStation.name} MRT`,
    area: bestStation.areaName,
    lat: bestStation.lat,
    lng: bestStation.lng,
    matchedOrigins,
    originDistances,
    averageDistanceKm,
    maxDistanceKm,
    directLineCount: bestDirectCount,
    kopitiamNote,
    summary: kopitiamNote,
    lines: [...bestStation.lines],
  };
}
