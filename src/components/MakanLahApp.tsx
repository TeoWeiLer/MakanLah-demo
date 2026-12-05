"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Ban,
  Check,
  Leaf,
  Lock,
  MapPin,
  MoreHorizontal,
  QrCode,
  RefreshCw,
  Send,
  ShieldBan,
  Smartphone,
  Sparkles,
  TrainFront,
  UserPlus,
  Utensils,
  Wallet,
  X,
} from "lucide-react";
import type {
  ActiveConstraints,
  KopiMood,
  Message,
  Poll,
  PollOption,
  PollVote,
  Profile,
  Room,
  RoomBootstrapPayload,
  VoteType,
} from "@/types/makanlah";
import {
  DEFAULT_CONSTRAINTS,
  DEMO_PROFILES,
  DEMO_ROOM,
} from "@/lib/demo-fallback";
import { resolveSgZone } from "@/lib/sg-zones";
import { detectMrtStationNamesFromMessages } from "@/lib/mrt-midpoint";
import {
  configureSupabaseRuntime,
  getSupabaseBrowserClient,
} from "@/lib/supabase/client";
import { KopiMascot } from "./KopiMascot";
import {
  ConstraintHeader,
  type RemovableConstraintKey,
} from "./ConstraintHeader";
import { AiSearchSequence } from "./AiSearchSequence";
import {
  GroupProfilesModal,
  type NewProfileInput,
} from "./GroupProfilesModal";
import { DemoControlsModal, QrJoinModal } from "./QrAndDemoModals";
import { PollCardList } from "./PollCardList";
import { ConsensusBanner } from "./ConsensusBanner";
import { Map3DSheet } from "./Map3DSheet";
import { VenueShieldCard, type VenueShieldData } from "./VenueShieldCard";
import {
  VoiceNoteButton,
  type VoiceNoteTranscriptMeta,
} from "./VoiceNoteButton";
import {
  MidpointPickerSheet,
  type MidpointSelectionResult,
} from "./MidpointPickerSheet";

const STARTER_CHIPS = [
  "How about Swee Choon? 🥟",
  "Near Bugis tonight",
  "Under $25 pls",
  "Need veg options",
  "Anything lah",
];

const DEMO_SCRIPT_TURNS: Array<{ alias: string; text: string }> = [
  {
    alias: "weilin",
    text: "Friday dinner near Bugis? What do you guys feel like?",
  },
  {
    alias: "marcus",
    text: "Hmm anything lah, maybe something spicy?",
  },
  {
    alias: "priya",
    text: "Up to you guys! Under $25 pls and no Japanese, just had sushi for lunch 😅",
  },
  {
    alias: "weilin",
    text: "Haha okay anything lah, both of you decide!",
  },
];

const ANYTHING_LAH_REGEX =
  /\b(anything(\s+lah)?|up\s+to\s+you|idk|don'?t\s+know|whatever|suka|any\s+where|anywhere|you\s+decide|no\s+preference)\b/i;

const DESKTOP_QUICK_SG_TAGS = [
  "Air-Con",
  "Under $15",
  "Under $30",
  "Veg-Friendly",
] as const;

interface MidpointCoords {
  lat: number;
  lng: number;
  stationName: string;
  areaLabel?: string;
}

function detectAnythingLahFromMessages(msgs: Message[]): boolean {
  const recentTexts = msgs.filter((m) => m.message_type === "text").slice(-8);
  let matches = 0;
  for (const m of recentTexts) {
    if (ANYTHING_LAH_REGEX.test(m.content || "")) {
      matches += 1;
    }
  }
  return matches >= 2;
}

function getProfileTagClassName(tag: string): string {
  if (tag === "Halal (MUIS)") {
    return "border border-emerald-700 bg-emerald-600 text-white";
  }
  if (tag === "Vegetarian") {
    return "border border-lime-700 bg-lime-600 text-white";
  }
  if (tag === "No Pork" || tag === "No Beef" || tag === "No Seafood") {
    return "border border-rose-300 bg-rose-100 text-rose-800";
  }
  return "border border-[#EDE4D8] bg-[#FAF6F0] text-[#6E6259]";
}

type ProfileWithSlug = Profile & { slug?: string | null };
type PollWithMeta = Poll & {
  message_id?: string | null;
  winning_option_id?: string | null;
};
type MessageWithMetadata = Message & {
  metadata?: Record<string, unknown> | null;
};

function extractShieldEvent(msg: Message): VenueShieldData | null {
  const metaShield = (msg as MessageWithMetadata).metadata?.shield;
  if (
    metaShield &&
    typeof metaShield === "object" &&
    "venue_name" in metaShield &&
    "status" in metaShield
  ) {
    return metaShield as VenueShieldData;
  }

  const trimmed = msg.content?.trim();
  if (!trimmed || !trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed) as { shield?: VenueShieldData };
    if (
      parsed.shield &&
      typeof parsed.shield === "object" &&
      "venue_name" in parsed.shield &&
      "status" in parsed.shield
    ) {
      return parsed.shield;
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function isMuisHalalProfile(profile?: Profile | null): boolean {
  if (!profile) return false;
  if (
    profile.halal_tier &&
    profile.halal_tier.trim().toUpperCase() !== "NONE" &&
    profile.halal_tier.toLowerCase().includes("muis")
  ) {
    return true;
  }
  const hc = profile.hard_constraints;
  if (Array.isArray(hc)) {
    return hc.some((c) => String(c).toLowerCase().includes("muis"));
  }
  if (typeof hc === "string") {
    return hc.toLowerCase().includes("muis");
  }
  if (hc && typeof hc === "object") {
    return JSON.stringify(hc).toLowerCase().includes("muis");
  }
  return false;
}

function recomputeHardConstraintsFromProfiles(profiles: Profile[]): string[] {
  const set = new Set<string>();
  for (const p of profiles) {
    if (isMuisHalalProfile(p)) set.add("MUIS_HALAL");
    const hc = p.hard_constraints;
    if (Array.isArray(hc)) {
      for (const item of hc) {
        const s = String(item).trim().toUpperCase();
        if (s) set.add(s);
      }
    } else if (typeof hc === "string" && hc.trim()) {
      set.add(hc.trim().toUpperCase());
    }
  }
  return Array.from(set);
}

function getProfileQuickTags(profile: Profile): string[] {
  const tags: string[] = [];
  if (isMuisHalalProfile(profile)) {
    tags.push("Halal (MUIS)");
  }
  const hc = profile.hard_constraints;
  const hcList: string[] = Array.isArray(hc)
    ? hc.map((x) => String(x).toUpperCase())
    : typeof hc === "string"
      ? [hc.toUpperCase()]
      : [];
  if (hcList.some((x) => x.includes("VEGETARIAN"))) tags.push("Vegetarian");
  if (hcList.some((x) => x.includes("NO_PORK"))) tags.push("No Pork");
  if (hcList.some((x) => x.includes("NO_BEEF"))) tags.push("No Beef");
  if (hcList.some((x) => x.includes("NO_SEAFOOD"))) tags.push("No Seafood");

  const sp = profile.soft_prefs;
  if (sp && typeof sp === "object" && !Array.isArray(sp)) {
    const favs = (sp as { favorite_cuisines?: unknown }).favorite_cuisines;
    if (Array.isArray(favs)) {
      for (const c of favs.slice(0, 2)) {
        const s = String(c).trim();
        if (s && !tags.includes(s)) tags.push(s);
      }
    }
  } else if (Array.isArray(sp)) {
    for (const c of sp.slice(0, 2)) {
      const s = String(c).trim();
      if (s && !s.toLowerCase().includes("budget") && !tags.includes(s)) {
        tags.push(s);
      }
    }
  }

  return tags.slice(0, 3);
}

function resolveProfileByAlias(
  profiles: Profile[],
  alias: string | null | undefined
): Profile | null {
  if (!alias || profiles.length === 0) return null;
  const target = normalizeKey(alias);
  if (!target) return null;

  return (
    profiles.find((p) => {
      const slug = (p as ProfileWithSlug).slug;
      return Boolean(slug && normalizeKey(slug) === target);
    }) ??
    profiles.find((p) => normalizeKey(p.id) === target) ??
    profiles.find((p) => normalizeKey(p.name) === target) ??
    profiles.find((p) => {
      const slug = (p as ProfileWithSlug).slug;
      return Boolean(slug && normalizeKey(slug).startsWith(target));
    }) ??
    profiles.find((p) => normalizeKey(p.name).startsWith(target)) ??
    null
  );
}

function extractPollId(
  content: string,
  polls: Poll[],
  messageId?: string
): string | null {
  if (messageId) {
    const byMsgId = polls.find(
      (p) => (p as PollWithMeta).message_id === messageId
    );
    if (byMsgId) return byMsgId.id;
  }
  const trimmed = content?.trim();
  if (!trimmed) return null;
  if (polls.some((p) => p.id === trimmed)) return trimmed;
  try {
    const parsed = JSON.parse(trimmed) as { poll_id?: string; pollId?: string };
    return parsed.poll_id ?? parsed.pollId ?? null;
  } catch {
    return null;
  }
}

function computeConsensusOptionId(
  poll: Poll,
  allVotes: PollVote[],
  memberCount: number,
  explicitWinnerId?: string | null
): string | null {
  const dbWinningId = (poll as PollWithMeta).winning_option_id;
  const resolvedExplicit = explicitWinnerId ?? dbWinningId ?? null;
  if (resolvedExplicit && poll.options.some((o) => o.id === resolvedExplicit)) {
    return resolvedExplicit;
  }

  const pollVotes = allVotes.filter((v) => v.poll_id === poll.id);
  const required = Math.max(1, memberCount);

  for (const opt of poll.options) {
    const optVotes = pollVotes.filter((v) => v.option_id === opt.id);
    const hasVeto = optVotes.some((v) => v.vote === "no");
    if (hasVeto) continue;
    const positiveVoters = new Set(
      optVotes
        .filter((v) => v.vote === "yes" || v.vote === "love")
        .map((v) => v.user_id)
    );
    if (positiveVoters.size >= required) {
      return opt.id;
    }
  }

  if (poll.status === "consensus" || poll.status === "decided") {
    let bestId: string | null = null;
    let bestScore = -1;
    for (const opt of poll.options) {
      const optVotes = pollVotes.filter((v) => v.option_id === opt.id);
      if (optVotes.some((v) => v.vote === "no")) continue;
      const score = optVotes.reduce(
        (acc, v) => acc + (v.vote === "love" ? 2 : v.vote === "yes" ? 1 : 0),
        0
      );
      if (score > bestScore) {
        bestScore = score;
        bestId = opt.id;
      }
    }
    return bestId ?? poll.options[0]?.id ?? null;
  }

  return null;
}

function formatTime(iso?: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function MakanLahApp() {
  const searchParams = useSearchParams();
  const asParam = searchParams.get("as");
  const joinParam = searchParams.get("join");
  const isJoinUrl = Boolean(joinParam && joinParam !== "0" && joinParam !== "false");

  const [room, setRoom] = useState<Room>(DEMO_ROOM);
  const [profiles, setProfiles] = useState<Profile[]>(DEMO_PROFILES);
  const [messages, setMessages] = useState<Message[]>([]);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [votes, setVotes] = useState<PollVote[]>([]);
  const [constraints, setConstraints] =
    useState<ActiveConstraints>(DEFAULT_CONSTRAINTS);
  const [mode, setMode] = useState<"supabase" | "demo_local">("demo_local");
  const [hasGoogleMapsKey, setHasGoogleMapsKey] = useState(
    Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY)
  );
  const [runtimeMapsKey, setRuntimeMapsKey] = useState<string>(
    () => (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim()
  );
  const [supabaseRuntimeTick, setSupabaseRuntimeTick] = useState(0);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [muisCount, setMuisCount] = useState<number>(38);
  const [outOfZoneNote, setOutOfZoneNote] = useState<string | null>(null);
  const [consensusMap, setConsensusMap] = useState<Record<string, string>>({});

  const [activeUserId, setActiveUserId] = useState<string>(DEMO_PROFILES[0].id);
  const [isJudgeView, setIsJudgeView] = useState<boolean>(
    Boolean(asParam || isJoinUrl)
  );
  const [showJoinPicker, setShowJoinPicker] = useState<boolean>(
    Boolean(isJoinUrl && !asParam)
  );
  const [hasPickedJoinProfile, setHasPickedJoinProfile] = useState<boolean>(false);
  const [inputText, setInputText] = useState("");

  const [isLoadingRoom, setIsLoadingRoom] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isRerollSearch, setIsRerollSearch] = useState(false);
  const [isVoting, setIsVoting] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isTriggeringFallback, setIsTriggeringFallback] = useState(false);
  const [isAddingProfile, setIsAddingProfile] = useState(false);
  const [isStartingSwapPoll, setIsStartingSwapPoll] = useState(false);
  const [showDemoSwitcher, setShowDemoSwitcher] = useState<boolean>(
    () => !Boolean(asParam || isJoinUrl)
  );

  // Wave 1 & 2 feature state: MRT Midpoint, Tie-Breaker / Anything Lah, Shuffle & Veto
  const [showMidpointModal, setShowMidpointModal] = useState(false);
  const [serverDetectedMrtStations, setServerDetectedMrtStations] = useState<
    string[]
  >([]);
  const [midpointCoords, setMidpointCoords] = useState<MidpointCoords | null>(
    null
  );
  const [serverAnythingLahDetected, setServerAnythingLahDetected] =
    useState(false);
  const [isDeciding, setIsDeciding] = useState(false);
  const [isShuffling, setIsShuffling] = useState(false);
  const [passedVenueIds, setPassedVenueIds] = useState<string[]>([]);
  const [decisionExplanationMap, setDecisionExplanationMap] = useState<
    Record<string, string>
  >({});

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showProfilesModal, setShowProfilesModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showDemoModal, setShowDemoModal] = useState(false);

  // 3D Map Sheet State
  const [map3dOpen, setMap3dOpen] = useState(false);
  const [map3dFocused, setMap3dFocused] = useState<PollOption | null>(null);
  const [map3dOptions, setMap3dOptions] = useState<PollOption[]>([]);

  // Refs for latest state inside async callbacks / demo script
  const messagesRef = useRef<Message[]>(messages);
  const constraintsRef = useRef<ActiveConstraints>(constraints);
  const profilesRef = useRef<Profile[]>(profiles);
  const pollsRef = useRef<Poll[]>(polls);
  const votesRef = useRef<PollVote[]>(votes);
  const roomRef = useRef<Room>(room);
  const midpointCoordsRef = useRef<MidpointCoords | null>(midpointCoords);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    constraintsRef.current = constraints;
  }, [constraints]);
  useEffect(() => {
    profilesRef.current = profiles;
  }, [profiles]);
  useEffect(() => {
    pollsRef.current = polls;
  }, [polls]);
  useEffect(() => {
    votesRef.current = votes;
  }, [votes]);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);
  useEffect(() => {
    midpointCoordsRef.current = midpointCoords;
  }, [midpointCoords]);

  const showToast = useCallback((msg: string, durationMs = 3000) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, durationMs);
  }, []);

  // Bootstrap room from GET /api/room
  const fetchRoomState = useCallback(async (silent = false) => {
    if (!silent) setIsLoadingRoom(true);
    try {
      const res = await fetch("/api/room", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as RoomBootstrapPayload;

      const loadedProfiles =
        data.profiles && data.profiles.length > 0 ? data.profiles : DEMO_PROFILES;
      const loadedRoom = data.room ?? DEMO_ROOM;
      const loadedConstraints: ActiveConstraints = {
        ...DEFAULT_CONSTRAINTS,
        ...(loadedRoom.active_constraints ?? {}),
      };

      setRoom(loadedRoom);
      setProfiles(loadedProfiles);
      setMessages(data.messages ?? []);
      setPolls(data.polls ?? []);
      setVotes(data.votes ?? []);
      const seededConsensus: Record<string, string> = {};
      for (const p of data.polls ?? []) {
        const winId = (p as PollWithMeta).winning_option_id;
        if (winId) {
          seededConsensus[p.id] = winId;
        }
      }
      if (Object.keys(seededConsensus).length > 0) {
        setConsensusMap((prev) => ({ ...seededConsensus, ...prev }));
      }
      setConstraints(loadedConstraints);
      setMode(data.mode ?? "demo_local");
      setHasGoogleMapsKey((prev) =>
        Boolean(
          prev ||
            data.hasGoogleMapsKey ||
            process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
        )
      );
      setHasGeminiKey(Boolean(data.hasGeminiKey));
      if (typeof data.muisCount === "number" && data.muisCount > 0) {
        setMuisCount(data.muisCount);
      }
      if (loadedConstraints.out_of_zone_note) {
        setOutOfZoneNote(loadedConstraints.out_of_zone_note);
      } else if ((data.polls ?? []).length === 0) {
        setOutOfZoneNote(null);
      }
    } catch {
      // Keep safe demo defaults
    } finally {
      if (!silent) setIsLoadingRoom(false);
    }
  }, []);

  // Hydrate runtime browser-safe public config from GET /api/config (for Cloud Run --source deploys)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/config", { cache: "no-store" });
        if (!res.ok) return;
        const cfg = (await res.json()) as {
          googleMapsApiKey?: string;
          supabaseUrl?: string;
          supabaseAnonKey?: string;
        };
        if (cancelled) return;
        const configured = configureSupabaseRuntime(
          cfg.supabaseUrl,
          cfg.supabaseAnonKey
        );
        if (configured) {
          setSupabaseRuntimeTick((t) => t + 1);
        }
        const mapsKey = (cfg.googleMapsApiKey || "").trim();
        if (mapsKey) {
          setRuntimeMapsKey(mapsKey);
          setHasGoogleMapsKey(true);
        }
      } catch {
        // Keep build-time env fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    fetchRoomState(false);
  }, [fetchRoomState]);

  // Apply ?as=persona or ?join=1 URL handling
  useEffect(() => {
    if (asParam) {
      const matched = resolveProfileByAlias(profiles, asParam);
      if (matched) {
        setActiveUserId(matched.id);
        setIsJudgeView(true);
        setShowJoinPicker(false);
      }
    } else if (isJoinUrl) {
      setIsJudgeView(true);
      if (!hasPickedJoinProfile) {
        setShowJoinPicker(true);
      }
      if (profiles.length > 0 && !profiles.some((p) => p.id === activeUserId)) {
        setActiveUserId(profiles[0].id);
      }
    } else {
      setIsJudgeView(false);
      setShowJoinPicker(false);
      if (profiles.length > 0 && !profiles.some((p) => p.id === activeUserId)) {
        setActiveUserId(profiles[0].id);
      }
    }
  }, [asParam, isJoinUrl, hasPickedJoinProfile, profiles, activeUserId]);

  // Subscribe to Supabase Realtime when mode === "supabase"
  useEffect(() => {
    if (mode !== "supabase") return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`makanlah-room-${room.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as Message;
            if (incoming.room_id && incoming.room_id !== roomRef.current.id) {
              return;
            }
            setMessages((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              const withoutTemp = prev.filter(
                (m) =>
                  !(
                    m.id.startsWith("temp-") &&
                    m.sender_id === incoming.sender_id &&
                    m.content === incoming.content
                  )
              );
              return [...withoutTemp, incoming];
            });
          } else if (payload.eventType === "DELETE") {
            fetchRoomState(true);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rooms" },
        (payload) => {
          const updated = payload.new as Room;
          if (updated.id !== roomRef.current.id) return;
          const prevMemberCount = roomRef.current.member_ids?.length ?? 0;
          const nextMemberCount = updated.member_ids?.length ?? 0;
          setRoom(updated);
          if (updated.active_constraints) {
            const incomingConstraints = updated.active_constraints;
            setConstraints((prev) => {
              if (
                !incomingConstraints.last_analyzed_message_at ||
                !prev.last_analyzed_message_at ||
                incomingConstraints.last_analyzed_message_at >=
                  prev.last_analyzed_message_at
              ) {
                return { ...DEFAULT_CONSTRAINTS, ...incomingConstraints };
              }
              return prev;
            });
          }
          // If another device added a new member to the room, refresh profiles cleanly
          if (nextMemberCount !== prevMemberCount) {
            fetchRoomState(true);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "profiles" },
        (payload) => {
          const incoming = payload.new as Profile;
          setProfiles((prev) =>
            prev.some((p) => p.id === incoming.id) ? prev : [...prev, incoming]
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "polls" },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            const incoming = payload.new as Poll;
            if (incoming.room_id && incoming.room_id !== roomRef.current.id) {
              return;
            }
            setPolls((prev) => {
              const exists = prev.some((p) => p.id === incoming.id);
              if (exists) {
                return prev.map((p) => (p.id === incoming.id ? incoming : p));
              }
              return [...prev, incoming];
            });
            const winId = (incoming as PollWithMeta).winning_option_id;
            if (winId) {
              setConsensusMap((prev) => ({ ...prev, [incoming.id]: winId }));
            }
          } else if (payload.eventType === "DELETE") {
            fetchRoomState(true);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "poll_votes" },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            const incoming = payload.new as PollVote;
            setVotes((prev) => {
              const filtered = prev.filter(
                (v) =>
                  !(
                    v.poll_id === incoming.poll_id &&
                    v.user_id === incoming.user_id &&
                    v.option_id === incoming.option_id
                  )
              );
              return [...filtered, incoming];
            });
          } else if (payload.eventType === "DELETE") {
            const oldVote = payload.old as Partial<PollVote>;
            if (oldVote.id) {
              setVotes((prev) => prev.filter((v) => v.id !== oldVote.id));
            } else {
              fetchRoomState(true);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [mode, room.id, fetchRoomState, supabaseRuntimeTick]);

  // Derived states
  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeUserId) ?? profiles[0],
    [profiles, activeUserId]
  );

  const memberCount = useMemo(
    () => Math.max(profiles.length, room.member_ids?.length || 3),
    [profiles.length, room.member_ids]
  );

  const textMessageCount = useMemo(
    () => messages.filter((m) => m.message_type === "text").length,
    [messages]
  );

  const hasOpenOrConsensusPoll = useMemo(
    () =>
      polls.some(
        (p) =>
          p.status === "open" ||
          p.status === "consensus" ||
          p.status === "decided"
      ),
    [polls]
  );

  const latestOpenPoll = useMemo(() => {
    for (let i = polls.length - 1; i >= 0; i--) {
      const p = polls[i];
      const winnerId = computeConsensusOptionId(
        p,
        votes,
        memberCount,
        consensusMap[p.id]
      );
      if (!winnerId && p.status !== "rerolled") {
        return p;
      }
    }
    return null;
  }, [polls, votes, memberCount, consensusMap]);

  const detectedMrtStations = useMemo(() => {
    const clientStations = detectMrtStationNamesFromMessages(messages);
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const s of [...serverDetectedMrtStations, ...clientStations]) {
      const clean = s.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(clean);
      }
    }
    return merged;
  }, [serverDetectedMrtStations, messages]);

  const anythingLahDetected = useMemo(
    () =>
      Boolean(
        serverAnythingLahDetected ||
          constraints.passive_loop_detected ||
          detectAnythingLahFromMessages(messages)
      ),
    [serverAnythingLahDetected, constraints.passive_loop_detected, messages]
  );

  const anyConsensusPoll = useMemo(() => {
    for (let i = polls.length - 1; i >= 0; i--) {
      const p = polls[i];
      const winnerId = computeConsensusOptionId(
        p,
        votes,
        memberCount,
        consensusMap[p.id]
      );
      if (winnerId) return { poll: p, winnerId };
    }
    return null;
  }, [polls, votes, memberCount, consensusMap]);

  const showProactiveNudge =
    !isSearching &&
    !hasOpenOrConsensusPoll &&
    (Boolean(constraints.passive_loop_detected) ||
      Boolean(constraints.ready_to_suggest) ||
      textMessageCount >= 4);

  const kopiMood: KopiMood = useMemo(() => {
    if (isSearching) return "searching";
    if (anyConsensusPoll) return "celebrating";
    if (isAnalyzing) return "listening";
    if (constraints.passive_loop_detected) return "dizzy";
    if (constraints.ready_to_suggest || textMessageCount >= 4) return "ready";
    if (textMessageCount > 0) return "listening";
    return "idle";
  }, [
    isSearching,
    anyConsensusPoll,
    isAnalyzing,
    constraints.passive_loop_detected,
    constraints.ready_to_suggest,
    textMessageCount,
  ]);

  const resolvedZone = useMemo(
    () =>
      resolveSgZone(
        constraints.location_anchor,
        constraints.decisions?.location_zone
      ),
    [constraints.location_anchor, constraints.decisions?.location_zone]
  );

  // Auto-scroll smoothly on new messages, polls, search animation, or consensus
  useEffect(() => {
    const timer = window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [
    messages.length,
    polls.length,
    isSearching,
    showProactiveNudge,
    anyConsensusPoll?.winnerId,
  ]);

  // Add a new profile to the group via POST /api/profiles
  const handleAddProfile = useCallback(
    async (input: NewProfileInput) => {
      setIsAddingProfile(true);
      try {
        const res = await fetch("/api/profiles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId: roomRef.current.id,
            ...input,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          profile?: Profile;
          room?: Room;
        };

        if (data.profile) {
          const newProfile = data.profile;
          setProfiles((prev) =>
            prev.some((p) => p.id === newProfile.id)
              ? prev
              : [...prev, newProfile]
          );
          setActiveUserId(newProfile.id);

          if (data.room) {
            setRoom(data.room);
            if (data.room.active_constraints) {
              setConstraints((prev) => ({
                ...DEFAULT_CONSTRAINTS,
                ...prev,
                ...data.room!.active_constraints,
              }));
            }
          } else {
            // Local demo sync of hard_constraints & member_ids
            const addedHard = input.silent_requirements ?? [];
            setRoom((prev) => ({
              ...prev,
              member_ids: prev.member_ids.includes(newProfile.id)
                ? prev.member_ids
                : [...prev.member_ids, newProfile.id],
            }));
            if (addedHard.length > 0) {
              setConstraints((prev) => {
                const mergedHard = Array.from(
                  new Set([...(prev.hard_constraints ?? []), ...addedHard])
                );
                const needsVeg =
                  Boolean(prev.needs_vegetarian) ||
                  mergedHard.some((h) => h.toUpperCase().includes("VEGETARIAN"));
                return {
                  ...prev,
                  hard_constraints: mergedHard,
                  needs_vegetarian: needsVeg,
                };
              });
            }
          }

          if (isJoinUrl || showJoinPicker) {
            setHasPickedJoinProfile(true);
            setShowJoinPicker(false);
            setIsJudgeView(true);
          }
          setShowProfilesModal(false);
          showToast(`Added ${newProfile.avatar_emoji} ${newProfile.name}`);
        }
      } catch {
        showToast("Couldn't save profile — try again.");
      } finally {
        setIsAddingProfile(false);
      }
    },
    [isJoinUrl, showJoinPicker, showToast]
  );

  // Edit an existing member profile via PATCH /api/profiles
  const handleUpdateProfile = useCallback(
    async (profileId: string, input: NewProfileInput) => {
      setIsAddingProfile(true);
      try {
        const res = await fetch("/api/profiles", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            profileId,
            roomId: roomRef.current.id,
            ...input,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          profile?: Profile;
          room?: Room;
        };

        const updatedProfile: Profile = data.profile ?? {
          ...(profilesRef.current.find((p) => p.id === profileId) ?? {
            id: profileId,
            name: input.name,
            avatar_emoji: input.avatar_emoji,
            hard_constraints: input.silent_requirements,
            halal_tier: input.silent_requirements.includes("MUIS_HALAL")
              ? "MUIS_CERTIFIED_ONLY"
              : "NONE",
            soft_prefs: {
              favorite_cuisines: input.favorite_cuisines,
              vibe_prefs: input.vibe_prefs,
            },
          }),
          name: input.name,
          avatar_emoji: input.avatar_emoji,
          hard_constraints: input.silent_requirements,
          halal_tier: input.silent_requirements.includes("MUIS_HALAL")
            ? "MUIS_CERTIFIED_ONLY"
            : "NONE",
          soft_prefs: {
            favorite_cuisines: input.favorite_cuisines,
            vibe_prefs: input.vibe_prefs,
          },
        };

        const nextProfiles = profilesRef.current.map((p) =>
          p.id === profileId ? updatedProfile : p
        );
        setProfiles(nextProfiles);

        if (data.room) {
          setRoom(data.room);
          if (data.room.active_constraints) {
            setConstraints((prev) => ({
              ...DEFAULT_CONSTRAINTS,
              ...prev,
              ...data.room!.active_constraints,
            }));
          }
        } else {
          const hardLocks = recomputeHardConstraintsFromProfiles(nextProfiles);
          setConstraints((prev) => ({
            ...prev,
            hard_constraints: hardLocks,
            needs_vegetarian: hardLocks.includes("VEGETARIAN"),
          }));
        }

        showToast(`Updated ${updatedProfile.avatar_emoji} ${updatedProfile.name}`);
      } catch {
        showToast("Couldn't update profile — try again.");
      } finally {
        setIsAddingProfile(false);
      }
    },
    [showToast]
  );

  // Remove a member profile from the room via DELETE /api/profiles
  const handleRemoveProfile = useCallback(
    async (profileId: string) => {
      if (profilesRef.current.length <= 1) return;
      setIsAddingProfile(true);
      try {
        const res = await fetch(
          `/api/profiles?profileId=${encodeURIComponent(
            profileId
          )}&roomId=${encodeURIComponent(roomRef.current.id)}`,
          { method: "DELETE" }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          room?: Room;
          removedProfileId?: string;
        };

        const removed = profilesRef.current.find((p) => p.id === profileId);
        const nextProfiles = profilesRef.current.filter(
          (p) => p.id !== profileId
        );
        setProfiles(nextProfiles);

        if (activeUserId === profileId && nextProfiles[0]) {
          setActiveUserId(nextProfiles[0].id);
        }

        if (data.room) {
          setRoom(data.room);
          if (data.room.active_constraints) {
            setConstraints((prev) => ({
              ...DEFAULT_CONSTRAINTS,
              ...prev,
              ...data.room!.active_constraints,
            }));
          }
        } else {
          const hardLocks = recomputeHardConstraintsFromProfiles(nextProfiles);
          setRoom((prev) => ({
            ...prev,
            member_ids: prev.member_ids.filter((id) => id !== profileId),
          }));
          setConstraints((prev) => ({
            ...prev,
            hard_constraints: hardLocks,
            needs_vegetarian: hardLocks.includes("VEGETARIAN"),
          }));
        }

        if (removed) {
          showToast(`Removed ${removed.name}`);
        }
      } catch {
        showToast("Couldn't remove profile — try again.");
      } finally {
        setIsAddingProfile(false);
      }
    },
    [activeUserId, showToast]
  );

  // Send a chat message
  const sendMessageContent = useCallback(
    async (rawText: string, overrideSenderId?: string) => {
      const content = rawText.trim();
      if (!content) return;

      const senderId = overrideSenderId ?? activeUserId;
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticMsg: Message = {
        id: tempId,
        room_id: roomRef.current.id,
        sender_id: senderId,
        content,
        message_type: "text",
        created_at: new Date().toISOString(),
      };

      const priorMessages = messagesRef.current;
      const nextLocalMessages = [...priorMessages, optimisticMsg];
      setMessages(nextLocalMessages);
      setIsSending(true);
      setIsAnalyzing(true);

      try {
        const res = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId: roomRef.current.id,
            senderId,
            content,
            localMessages: priorMessages,
            localProfiles: profilesRef.current,
            prevConstraints: constraintsRef.current,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          message?: Message;
          activeConstraints?: ActiveConstraints;
          shieldMessage?: Message | null;
          shieldEvent?: VenueShieldData | null;
          detectedMrtStations?: string[];
          anythingLahDetected?: boolean;
        };

        if (Array.isArray(data.detectedMrtStations)) {
          setServerDetectedMrtStations(data.detectedMrtStations);
        }
        if (typeof data.anythingLahDetected === "boolean") {
          setServerAnythingLahDetected(data.anythingLahDetected);
        }

        if (data.message) {
          const saved = data.message;
          setMessages((prev) => {
            if (prev.some((m) => m.id === saved.id)) {
              return prev.filter((m) => m.id !== tempId);
            }
            return prev.map((m) => (m.id === tempId ? saved : m));
          });
        }

        if (data.shieldMessage) {
          const incomingShield = data.shieldMessage;
          setMessages((prev) =>
            prev.some((m) => m.id === incomingShield.id)
              ? prev
              : [...prev, incomingShield]
          );
        } else if (data.shieldEvent) {
          const localShieldMsg: MessageWithMetadata = {
            id: `shield-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            room_id: roomRef.current.id,
            sender_id: senderId,
            content: JSON.stringify({ shield: data.shieldEvent }),
            message_type: "ai_nudge",
            created_at: new Date().toISOString(),
            metadata: { shield: data.shieldEvent },
          };
          setMessages((prev) => [...prev, localShieldMsg]);
        }

        if (data.activeConstraints) {
          const incomingConstraints = data.activeConstraints;
          setConstraints((prev) => {
            if (
              incomingConstraints.last_analyzed_message_at &&
              prev.last_analyzed_message_at &&
              incomingConstraints.last_analyzed_message_at <
                prev.last_analyzed_message_at
            ) {
              return prev;
            }
            return {
              ...DEFAULT_CONSTRAINTS,
              ...prev,
              ...incomingConstraints,
            };
          });
        }
      } catch {
        showToast("Message saved locally.");
      } finally {
        setIsSending(false);
        setIsAnalyzing(false);
      }
    },
    [activeUserId, showToast]
  );

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isSending) return;
    const toSend = inputText;
    setInputText("");
    await sendMessageContent(toSend);
  };

  const handleVoiceTranscript = useCallback(
    async (text: string, meta?: VoiceNoteTranscriptMeta) => {
      const clean = text.trim();
      if (!clean) return;
      if (meta?.summary) {
        showToast(meta.summary, 2800);
      }
      await sendMessageContent(clean);
    },
    [sendMessageContent, showToast]
  );

  const handleApplyMidpoint = useCallback(
    async (result: MidpointSelectionResult) => {
      setShowMidpointModal(false);
      const anchorLabel = /\bmrt\b/i.test(result.stationName)
        ? result.stationName
        : `${result.stationName} MRT`;
      const nextMidpoint: MidpointCoords = {
        lat: result.lat,
        lng: result.lng,
        stationName: result.stationName,
        areaLabel: result.areaLabel,
      };
      setMidpointCoords(nextMidpoint);
      midpointCoordsRef.current = nextMidpoint;

      const updatedConstraints: ActiveConstraints = {
        ...constraintsRef.current,
        location_anchor: anchorLabel,
      };
      constraintsRef.current = updatedConstraints;
      setConstraints(updatedConstraints);
      setOutOfZoneNote(null);

      showToast(`Midpoint locked: ${anchorLabel}`, 3000);
      const originsText =
        result.sourceStations.length >= 2
          ? ` (halfway for ${result.sourceStations.join(" + ")})`
          : "";
      await sendMessageContent(
        `Let's meet halfway at ${anchorLabel}${originsText}!`
      );
    },
    [sendMessageContent, showToast]
  );

  // Trigger recommendation
  const handleRecommend = useCallback(
    async (opts?: {
      useFallback?: boolean;
      isReroll?: boolean;
      extraExcludes?: string[];
      excludeIds?: string[];
      excludeNames?: string[];
    }) => {
      if (isSearching) return;
      const useFallback = Boolean(opts?.useFallback);
      const isReroll = Boolean(opts?.isReroll);

      setIsSearching(true);
      setIsRerollSearch(isReroll);
      if (useFallback) setIsTriggeringFallback(true);

      const previousVenueNames = Array.from(
        new Set([
          ...pollsRef.current.flatMap((p) => p.options.map((o) => o.name)),
          ...(opts?.extraExcludes ?? []),
          ...(opts?.excludeNames ?? []),
        ])
      );
      const excludeIds = Array.from(new Set(opts?.excludeIds ?? []));
      const excludeNames = Array.from(
        new Set([
          ...(opts?.excludeNames ?? []),
          ...(isReroll || useFallback ? previousVenueNames : []),
        ])
      );
      const activeMidpoint = constraintsRef.current.location_anchor
        ? midpointCoordsRef.current
        : null;

      try {
        const res = await fetch("/api/recommend", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId: roomRef.current.id,
            excludeVenues: isReroll || useFallback ? previousVenueNames : [],
            ...(excludeIds.length > 0 ? { excludeIds } : {}),
            ...(excludeNames.length > 0 ? { excludeNames } : {}),
            ...(activeMidpoint
              ? {
                  midpointLat: activeMidpoint.lat,
                  midpointLng: activeMidpoint.lng,
                  midpointStation: activeMidpoint.stationName,
                }
              : {}),
            useFallback,
            constraints: constraintsRef.current,
            profiles: profilesRef.current,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          poll?: Poll;
          message?: Message;
          outOfZoneNote?: string | null;
          muisScannedCount?: number;
        };

        if (typeof data.muisScannedCount === "number" && data.muisScannedCount > 0) {
          setMuisCount(data.muisScannedCount);
        }
        if (data.outOfZoneNote !== undefined) {
          setOutOfZoneNote(data.outOfZoneNote);
        }

        if (data.poll) {
          const newPoll = data.poll;
          setPolls((prev) =>
            prev.some((p) => p.id === newPoll.id)
              ? prev.map((p) => (p.id === newPoll.id ? newPoll : p))
              : [...prev, newPoll]
          );
        }

        if (data.message) {
          const newMsg = data.message;
          setMessages((prev) =>
            prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]
          );
        }
      } catch {
        showToast("Couldn't load spots — try Demo Controls.");
      } finally {
        setIsSearching(false);
        setIsRerollSearch(false);
        setIsTriggeringFallback(false);
      }
    },
    [isSearching, showToast]
  );

  // Launch an instant live poll from Awkwardness Shield swap options
  const handleStartSwapPoll = useCallback(
    async (options: PollOption[]) => {
      if (isStartingSwapPoll || options.length === 0) return;
      setIsStartingSwapPoll(true);
      try {
        const res = await fetch("/api/recommend", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId: roomRef.current.id,
            customOptions: options,
            constraints: constraintsRef.current,
            profiles: profilesRef.current,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          poll?: Poll;
          message?: Message;
        };

        if (data.poll) {
          const newPoll = data.poll;
          setPolls((prev) =>
            prev.some((p) => p.id === newPoll.id)
              ? prev.map((p) => (p.id === newPoll.id ? newPoll : p))
              : [...prev, newPoll]
          );
        }
        if (data.message) {
          const newMsg = data.message;
          setMessages((prev) =>
            prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]
          );
        }
      } catch {
        showToast("Couldn't start swap poll — try again.");
      } finally {
        setIsStartingSwapPoll(false);
      }
    },
    [isStartingSwapPoll, showToast]
  );

  // Vote on a poll option
  const handleVote = useCallback(
    async (pollId: string, optionId: string, vote: VoteType) => {
      const targetPoll = pollsRef.current.find((p) => p.id === pollId);
      if (!targetPoll) return;

      const userId = activeUserId;
      const optimisticVotes = [
        ...votesRef.current.filter(
          (v) =>
            !(
              v.poll_id === pollId &&
              v.user_id === userId &&
              v.option_id === optionId
            )
        ),
        { poll_id: pollId, user_id: userId, option_id: optionId, vote },
      ];
      setVotes(optimisticVotes);
      setIsVoting(true);

      try {
        const res = await fetch("/api/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pollId,
            userId,
            optionId,
            vote,
            memberIds: profilesRef.current.map((p) => p.id),
            currentVotes: optimisticVotes.filter((v) => v.poll_id === pollId),
            options: targetPoll.options,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          votes?: PollVote[];
          status?: string;
          consensusOptionId?: string | null;
          allVetoed?: boolean;
        };

        if (Array.isArray(data.votes)) {
          const serverPollVotes = data.votes;
          setVotes((prev) => [
            ...prev.filter((v) => v.poll_id !== pollId),
            ...serverPollVotes,
          ]);
        }

        if (data.status) {
          setPolls((prev) =>
            prev.map((p) =>
              p.id === pollId ? { ...p, status: data.status! } : p
            )
          );
        }

        if (data.consensusOptionId) {
          setConsensusMap((prev) => ({
            ...prev,
            [pollId]: data.consensusOptionId!,
          }));
        }

        if (data.allVetoed) {
          showToast("Finding fresh spots...", 3200);
          const rejectedNames = targetPoll.options.map((o) => o.name);
          window.setTimeout(() => {
            handleRecommend({ isReroll: true, extraExcludes: rejectedNames });
          }, 450);
        }
      } catch {
        showToast("Vote saved locally.");
      } finally {
        setIsVoting(false);
      }
    },
    [activeUserId, handleRecommend, showToast]
  );

  // "Anything Lah" / Tie-Breaker AI Decision via POST /api/decide
  const handleDecideForUs = useCallback(
    async (pollId: string, trigger: "tie_breaker" | "anything_lah") => {
      if (isDeciding) return;
      const targetPoll = pollsRef.current.find((p) => p.id === pollId);
      if (!targetPoll || targetPoll.options.length === 0) return;

      setIsDeciding(true);
      try {
        const currentConstraints = constraintsRef.current;
        const currentProfiles = profilesRef.current;
        const hardUpper = (currentConstraints.hard_constraints ?? []).map((h) =>
          String(h).toUpperCase()
        );
        const requireMuisHalal =
          hardUpper.some((h) => h.includes("MUIS") || h.includes("HALAL")) ||
          currentProfiles.some((p) => isMuisHalalProfile(p));
        const requireVegetarian =
          Boolean(currentConstraints.needs_vegetarian) ||
          Boolean(
            currentConstraints.vegetarian_mode &&
              currentConstraints.vegetarian_mode !== "none"
          ) ||
          hardUpper.some((h) => h.includes("VEG"));

        const res = await fetch("/api/decide", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pollId,
            options: targetPoll.options,
            votes: votesRef.current.filter((v) => v.poll_id === pollId),
            constraints: {
              ...currentConstraints,
              require_muis_halal: requireMuisHalal,
              require_vegetarian: requireVegetarian,
            },
            profiles: currentProfiles,
            trigger,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          winningOptionId?: string;
          winner?: PollOption;
          explanation?: string;
          kopiCelebration?: string;
          status?: string;
        };

        const winningId =
          data.winningOptionId ?? data.winner?.id ?? targetPoll.options[0]?.id;
        if (!winningId) return;

        setConsensusMap((prev) => ({ ...prev, [pollId]: winningId }));
        setPolls((prev) =>
          prev.map((p) =>
            p.id === pollId
              ? {
                  ...p,
                  status: "consensus",
                  winning_option_id: winningId,
                }
              : p
          )
        );
        const explanationText =
          data.explanation?.trim() || data.kopiCelebration?.trim() || "";
        if (explanationText) {
          setDecisionExplanationMap((prev) => ({
            ...prev,
            [pollId]: explanationText,
          }));
        }
        showToast(
          data.kopiCelebration ||
            `Settled on ${data.winner?.name ?? "your top spot"}!`,
          3800
        );
      } catch {
        showToast("Couldn't break the tie — try again.");
      } finally {
        setIsDeciding(false);
      }
    },
    [isDeciding, showToast]
  );

  // Shuffle fresh picks excluding current + passed venues
  const handleShufflePoll = useCallback(
    async (excludeIds: string[], excludeNames: string[]) => {
      if (isShuffling || isSearching) return;
      setIsShuffling(true);
      try {
        await handleRecommend({
          isReroll: true,
          excludeIds,
          excludeNames,
          extraExcludes: excludeNames,
        });
      } finally {
        setIsShuffling(false);
      }
    },
    [isShuffling, isSearching, handleRecommend]
  );

  // Pass / Veto a venue locally (excluded on shuffle)
  const handlePassVenue = useCallback(
    (venueId: string, venueName: string) => {
      setPassedVenueIds((prev) => {
        if (prev.includes(venueId)) {
          showToast(`Restored ${venueName}`, 2000);
          return prev.filter((id) => id !== venueId);
        }
        showToast(`Passed on ${venueName} — excluded on shuffle`, 2400);
        return [...prev, venueId];
      });
    },
    [showToast]
  );

  // Remove soft chat filters ONLY (never unlocks hard dietary locks!)
  const handleRemoveConstraint = useCallback(
    (key: RemovableConstraintKey, value?: string) => {
      const hardFromProfiles = recomputeHardConstraintsFromProfiles(
        profilesRef.current
      );
      const hasProfileVegLock = hardFromProfiles.some((h) =>
        h.includes("VEGETARIAN")
      );

      if (key === "veg" && hasProfileVegLock) {
        showToast("Vegetarian is locked by a group member's profile.", 2600);
        return;
      }

      setConstraints((prev) => {
        const next: ActiveConstraints = { ...prev };
        if (key === "location") {
          next.location_anchor = null;
          setMidpointCoords(null);
          midpointCoordsRef.current = null;
          setOutOfZoneNote(null);
        } else if (key === "budget") {
          next.budget_max_sgd = null;
        } else if (key === "veto" && value) {
          const target = value.trim().toLowerCase();
          next.vetoed_cuisines = (prev.vetoed_cuisines ?? []).filter(
            (c) => c.trim().toLowerCase() !== target
          );
        } else if (key === "vibe" && value) {
          const target = value.trim().toLowerCase();
          next.desired_vibes = (prev.desired_vibes ?? []).filter(
            (v) => v.trim().toLowerCase() !== target
          );
        } else if (key === "veg") {
          next.needs_vegetarian = false;
          next.vegetarian_mode = "none";
        } else if (key === "hawker") {
          next.wants_hawker = false;
        }
        constraintsRef.current = next;
        return next;
      });
    },
    [showToast]
  );

  // Toggle Quick SG Tags ("Air-Con", "Under $15", "Under $30", "Veg-Friendly")
  const handleToggleQuickTag = useCallback(
    (tag: string) => {
      const lower = tag.trim().toLowerCase();
      const hardFromProfiles = recomputeHardConstraintsFromProfiles(
        profilesRef.current
      );
      const hasProfileVegLock = hardFromProfiles.some((h) =>
        h.includes("VEGETARIAN")
      );

      setConstraints((prev) => {
        const next: ActiveConstraints = { ...prev };
        if (lower === "air-con") {
          const currentVibes = prev.desired_vibes ?? [];
          const exists = currentVibes.some((v) => {
            const vl = v.toLowerCase();
            return vl.includes("air-con") || vl.includes("aircon");
          });
          next.desired_vibes = exists
            ? currentVibes.filter((v) => {
                const vl = v.toLowerCase();
                return !vl.includes("air-con") && !vl.includes("aircon");
              })
            : [...currentVibes, "Air-Con"];
        } else if (lower === "under $15") {
          next.budget_max_sgd = prev.budget_max_sgd === 15 ? null : 15;
        } else if (lower === "under $30") {
          next.budget_max_sgd = prev.budget_max_sgd === 30 ? null : 30;
        } else if (lower === "veg-friendly") {
          if (hasProfileVegLock) {
            showToast("Vegetarian is already locked by group profile.", 2400);
            return prev;
          }
          const isCurrentlyVeg = Boolean(
            prev.needs_vegetarian ||
              (prev.vegetarian_mode && prev.vegetarian_mode !== "none")
          );
          next.needs_vegetarian = !isCurrentlyVeg;
          next.vegetarian_mode = !isCurrentlyVeg ? "veg_options" : "none";
        }
        constraintsRef.current = next;
        return next;
      });
    },
    [showToast]
  );

  const handleSelectDemoProfile = useCallback(
    (profileId: string) => {
      setActiveUserId(profileId);
      const matched = profilesRef.current.find((p) => p.id === profileId);
      if (matched) {
        showToast(`Active persona: ${matched.avatar_emoji} ${matched.name}`, 2000);
      }
    },
    [showToast]
  );

  // Open 3D Fly-To Map Sheet
  const handleOpen3DMap = useCallback(
    (option: PollOption, allOptions: PollOption[]) => {
      setMap3dFocused(option);
      setMap3dOptions(allOptions.length > 0 ? allOptions : [option]);
      setMap3dOpen(true);
    },
    []
  );

  // Reset room from Demo Controls
  const handleResetRoom = useCallback(async () => {
    setIsResetting(true);
    try {
      await fetch("/api/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: roomRef.current.id }),
      });
      setMessages([]);
      setPolls([]);
      setVotes([]);
      setConsensusMap({});
      setDecisionExplanationMap({});
      setPassedVenueIds([]);
      setServerDetectedMrtStations([]);
      setServerAnythingLahDetected(false);
      setMidpointCoords(null);
      midpointCoordsRef.current = null;
      setConstraints(DEFAULT_CONSTRAINTS);
      setOutOfZoneNote(null);
      setShowDemoModal(false);
      showToast("Room reset.");
    } catch {
      showToast("Could not reset room.");
    } finally {
      setIsResetting(false);
    }
  }, [showToast]);

  // Cached demo poll fallback
  const handleTriggerFallback = useCallback(async () => {
    setShowDemoModal(false);
    await handleRecommend({ useFallback: true });
  }, [handleRecommend]);

  // Auto-play 4-message demo banter
  const handleFireDemoScript = useCallback(async () => {
    for (let i = 0; i < DEMO_SCRIPT_TURNS.length; i++) {
      const turn = DEMO_SCRIPT_TURNS[i];
      const profile =
        resolveProfileByAlias(profilesRef.current, turn.alias) ??
        profilesRef.current[i % profilesRef.current.length];
      if (!profile) continue;

      if (!isJudgeView) {
        setActiveUserId(profile.id);
      }
      await sendMessageContent(turn.text, profile.id);
      if (i < DEMO_SCRIPT_TURNS.length - 1) {
        await new Promise((r) => window.setTimeout(r, 700));
      }
    }
  }, [isJudgeView, sendMessageContent]);

  const handleSelectJoinProfile = (profile: Profile) => {
    setActiveUserId(profile.id);
    setHasPickedJoinProfile(true);
    setShowJoinPicker(false);
    setIsJudgeView(true);
  };

  // Track which polls are already rendered via message_type === "poll"
  const renderedPollIds = useMemo(() => {
    const ids = new Set<string>();
    for (const msg of messages) {
      if (msg.message_type === "poll") {
        const pid = extractPollId(msg.content, polls, msg.id);
        if (pid) ids.add(pid);
      }
    }
    return ids;
  }, [messages, polls]);

  const orphanPolls = useMemo(
    () => polls.filter((p) => !renderedPollIds.has(p.id)),
    [polls, renderedPollIds]
  );

  const renderPollBlock = (poll: Poll) => {
    const winnerId = computeConsensusOptionId(
      poll,
      votes,
      memberCount,
      consensusMap[poll.id]
    );
    const winnerOption = winnerId
      ? poll.options.find((o) => o.id === winnerId) ?? null
      : null;

    return (
      <div key={`poll-block-${poll.id}`} className="space-y-3">
        {outOfZoneNote && poll.id === polls[polls.length - 1]?.id && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700" />
            <span>{outOfZoneNote}</span>
          </div>
        )}

        <PollCardList
          poll={poll}
          votes={votes}
          profiles={profiles}
          activeUserId={activeUserId}
          isVoting={isVoting}
          onVote={handleVote}
          onOpen3DMap={handleOpen3DMap}
          consensusOptionId={winnerId}
          onDecideForUs={handleDecideForUs}
          isDeciding={isDeciding}
          onShufflePoll={handleShufflePoll}
          isShuffling={isShuffling}
          passedVenueIds={passedVenueIds}
          onPassVenue={handlePassVenue}
        />

        {winnerOption && (
          <ConsensusBanner
            winner={winnerOption}
            allOptions={poll.options}
            onOpen3DMap={handleOpen3DMap}
            memberCount={profiles.length}
            explanation={decisionExplanationMap[poll.id]}
          />
        )}
      </div>
    );
  };

  const constraintsExt = constraints as ActiveConstraints & {
    needs_vegetarian?: boolean;
    vegetarian_mode?: "none" | "veg_options" | "fully_vegetarian" | string;
  };
  const needsVeg = Boolean(
    constraintsExt.needs_vegetarian ||
      (constraintsExt.vegetarian_mode &&
        constraintsExt.vegetarian_mode !== "none")
  );
  const hardLocksUpper = useMemo(() => {
    const fromConstraints = (constraints.hard_constraints ?? []).map((h) =>
      String(h).toUpperCase()
    );
    const fromProfiles = recomputeHardConstraintsFromProfiles(profiles);
    return Array.from(new Set([...fromConstraints, ...fromProfiles]));
  }, [constraints.hard_constraints, profiles]);
  const hasMuisLock =
    hardLocksUpper.some((h) => h.includes("MUIS") || h.includes("HALAL")) ||
    profiles.some((p) => isMuisHalalProfile(p));
  const hasHardVegLock = hardLocksUpper.some((h) => h.includes("VEGETARIAN"));
  const hasVegLock = needsVeg || hasHardVegLock;
  const vegModeLabel =
    hasHardVegLock || constraintsExt.vegetarian_mode === "fully_vegetarian"
      ? "100% Veg Locked"
      : "Veg Options";
  const extraSilentLocks = useMemo(() => {
    const locks: string[] = [];
    if (hardLocksUpper.some((h) => h.includes("NO_PORK"))) locks.push("No Pork");
    if (hardLocksUpper.some((h) => h.includes("NO_BEEF"))) locks.push("No Beef");
    if (hardLocksUpper.some((h) => h.includes("NO_SEAFOOD")))
      locks.push("No Seafood");
    return locks;
  }, [hardLocksUpper]);

  const isMrtLocationAnchor = Boolean(
    constraints.location_anchor &&
      /\b(mrt|midpoint|interchange|station)\b/i.test(
        constraints.location_anchor
      )
  );

  const isDesktopQuickTagActive = (tag: string): boolean => {
    const lower = tag.toLowerCase();
    if (lower === "air-con") {
      return (constraints.desired_vibes ?? []).some(
        (v) =>
          v.toLowerCase().includes("air-con") ||
          v.toLowerCase().includes("aircon")
      );
    }
    if (lower === "under $15") return constraints.budget_max_sgd === 15;
    if (lower === "under $30") return constraints.budget_max_sgd === 30;
    if (lower === "veg-friendly") return hasVegLock;
    return false;
  };

  const showAnythingLahBanner =
    anythingLahDetected && !anyConsensusPoll && !isSearching;

  const showMrtMidpointBanner = detectedMrtStations.length >= 2;

  return (
    <main className="relative flex min-h-[100dvh] w-full items-center justify-center bg-[#F2EAE0] text-[#1F1A17] lg:p-5 overflow-hidden">
      {/* Mobile: Full-Bleed Single Column | Desktop (lg+): Spacious 2-Column Foodie.Id Web App */}
      <div className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#FAF6F0] lg:mx-auto lg:my-auto lg:grid lg:h-[min(92vh,880px)] lg:max-w-[1280px] lg:grid-cols-[330px_1fr] lg:rounded-[28px] lg:border lg:border-[#E8DFD1] lg:shadow-[0_12px_40px_rgba(31,26,23,0.08)]">
        {/* LEFT DESKTOP SIDEBAR (lg+) */}
        <aside className="hidden lg:flex flex-col border-r border-[#E8DFD1] bg-white p-5 gap-5 overflow-y-auto">
          {/* Brand Block */}
          <div className="flex items-center gap-3">
            <div className="shrink-0">
              <KopiMascot mood={kopiMood} size={44} />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold tracking-tight text-[#1F1A17] truncate">
                {room.name || "MakanLah!"}
              </h1>
              <p className="text-xs text-[#6E6259]">Group dining, sorted.</p>
            </div>
          </div>

          {/* Active Meal Filters Card */}
          <div className="rounded-[20px] border border-[#EDE4D8] bg-[#FAF6F0] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6E6259]">
                Active Meal Filters
              </span>
              <button
                type="button"
                onClick={() => setShowMidpointModal(true)}
                title="Calculate fair Singapore MRT midpoint"
                className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[10.5px] font-bold text-sky-700 transition hover:border-sky-300 hover:bg-sky-100 active:scale-95 cursor-pointer"
              >
                <TrainFront className="h-3 w-3 shrink-0 text-sky-600" />
                <span>MRT Midpoint</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {hasMuisLock && (
                <button
                  type="button"
                  onClick={() => setShowProfilesModal(true)}
                  title="Hard dietary lock from group profile — click to view members"
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-700 bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition hover:bg-emerald-700 cursor-pointer"
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>MUIS Halal Locked</span>
                </button>
              )}
              {hasVegLock && (
                <span className="inline-flex items-center gap-1 rounded-full border border-lime-700 bg-lime-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                  {hasHardVegLock ? (
                    <Lock className="h-3 w-3 shrink-0" />
                  ) : (
                    <Leaf className="h-3 w-3 shrink-0" />
                  )}
                  <span>{vegModeLabel}</span>
                  {!hasHardVegLock && (
                    <button
                      type="button"
                      onClick={() => handleRemoveConstraint("veg")}
                      aria-label="Remove vegetarian filter"
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/35 transition cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </span>
              )}
              {extraSilentLocks.map((lock) => (
                <button
                  key={lock}
                  type="button"
                  onClick={() => setShowProfilesModal(true)}
                  title="Hard dietary lock from group profile"
                  className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800 transition hover:bg-rose-200/80 cursor-pointer"
                >
                  <ShieldBan className="h-3 w-3 shrink-0 text-rose-600" />
                  <span>{lock}</span>
                  <Lock className="h-2.5 w-2.5 shrink-0 text-rose-500" />
                </button>
              ))}
              {constraints.location_anchor && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-700 bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                  {isMrtLocationAnchor ? (
                    <TrainFront className="h-3 w-3 shrink-0" />
                  ) : (
                    <MapPin className="h-3 w-3 shrink-0" />
                  )}
                  <span>{constraints.location_anchor}</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleRemoveConstraint(
                        "location",
                        constraints.location_anchor ?? undefined
                      )
                    }
                    aria-label={`Remove ${constraints.location_anchor} location filter`}
                    className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/35 transition cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )}
              {typeof constraints.budget_max_sgd === "number" &&
                constraints.budget_max_sgd > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                    <Wallet className="h-3 w-3 shrink-0 text-amber-700" />
                    <span>&lt; ${constraints.budget_max_sgd}</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleRemoveConstraint(
                          "budget",
                          String(constraints.budget_max_sgd)
                        )
                      }
                      aria-label="Remove budget filter"
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-200/90 text-amber-900 hover:bg-amber-300 transition cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                )}
              {(constraints.vetoed_cuisines ?? []).map((veto) => (
                <span
                  key={veto}
                  className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-800"
                >
                  <Ban className="h-3 w-3 shrink-0 text-red-600" />
                  <span>No {veto}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveConstraint("veto", veto)}
                    aria-label={`Remove No ${veto} filter`}
                    className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-red-200/80 text-red-800 hover:bg-red-300 transition cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
              {constraints.wants_hawker && (
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-300 bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-800">
                  <Utensils className="h-3 w-3 shrink-0 text-indigo-600" />
                  <span>Hawker</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveConstraint("hawker")}
                    aria-label="Remove Hawker filter"
                    className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-indigo-200/80 text-indigo-800 hover:bg-indigo-300 transition cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              )}
              {(constraints.desired_vibes ?? []).slice(0, 4).map((vibe) => (
                <span
                  key={vibe}
                  className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-800"
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-violet-600" />
                  <span>{vibe}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveConstraint("vibe", vibe)}
                    aria-label={`Remove ${vibe} vibe filter`}
                    className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-violet-200/80 text-violet-800 hover:bg-violet-300 transition cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>

            {/* Desktop 1-Tap Quick SG Filter Tags */}
            <div className="border-t border-[#E8DFD1] pt-2.5">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9A8E83]">
                Quick Filters
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DESKTOP_QUICK_SG_TAGS.map((tag) => {
                  const active = isDesktopQuickTagActive(tag);
                  const activeStyle =
                    tag === "Veg-Friendly"
                      ? "border-lime-700 bg-lime-600 text-white shadow-xs"
                      : tag === "Under $15" || tag === "Under $30"
                        ? "border-amber-500 bg-amber-500 text-white shadow-xs"
                        : "border-violet-700 bg-violet-600 text-white shadow-xs";
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleQuickTag(tag)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 cursor-pointer ${
                        active
                          ? activeStyle
                          : "border-[#E8DFD1] bg-white text-[#5C5149] hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800"
                      }`}
                    >
                      <span>{tag}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Group Members Inline List */}
          <div className="flex-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6E6259]">
                Group Members ({profiles.length})
              </span>
              <button
                type="button"
                onClick={() => setShowProfilesModal(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#FFF2EC] border border-[#FAD7C8] px-2.5 py-1 text-[11px] font-bold text-[#E04F26] transition hover:bg-[#FFE6DA] cursor-pointer"
              >
                <UserPlus className="h-3 w-3" />
                Add Profile
              </button>
            </div>

            <div className="space-y-2">
              {profiles.map((profile) => {
                const tags = getProfileQuickTags(profile);
                const isCurrent = profile.id === activeUserId;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => {
                      if (!isJudgeView && showDemoSwitcher) {
                        setActiveUserId(profile.id);
                      } else {
                        setShowProfilesModal(true);
                      }
                    }}
                    className={`flex w-full items-start gap-2.5 rounded-[18px] border p-2.5 text-left transition cursor-pointer ${
                      isCurrent
                        ? "border-[#FAD7C8] bg-[#FFF2EC]/65"
                        : "border-[#EDE4D8] bg-white hover:bg-[#FAF6F0]"
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#EDE4D8] bg-[#FAF6F0] text-base">
                      {profile.avatar_emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-[#1F1A17] truncate">
                          {profile.name}
                        </span>
                        {isCurrent && (
                          <span className="shrink-0 rounded-full bg-[#E04F26] px-1.5 py-0.5 text-[9px] font-bold text-white">
                            Active
                          </span>
                        )}
                      </div>
                      {tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {tags.map((tag) => (
                            <span
                              key={tag}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${getProfileTagClassName(tag)}`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Join on Phone Bottom Card */}
          <div className="mt-auto rounded-[20px] border border-[#EDE4D8] bg-[#FAF6F0] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[#E04F26]" />
                <span className="text-xs font-bold text-[#1F1A17]">
                  Join on Phone
                </span>
              </div>
              {!isJudgeView && (
                <button
                  type="button"
                  onClick={() => setShowDemoModal(true)}
                  title="Demo Controls"
                  aria-label="Open Demo Controls"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-[#EDE4D8] bg-white text-[#6E6259] hover:text-[#1F1A17] hover:bg-[#F2EAE0] transition cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              )}
            </div>
            <p className="text-[11px] leading-snug text-[#6E6259]">
              Scan the live QR code so friends can pick their profile &amp; vote
              together.
            </p>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#E04F26] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#C63D19] active:scale-[0.98] cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5" />
              Show Live QR Code
            </button>
            {!isJudgeView && (
              <button
                type="button"
                onClick={() => setShowDemoSwitcher((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl border border-[#EDE4D8] bg-white px-3 py-1.5 text-[11px] font-medium text-[#6E6259] hover:text-[#1F1A17] transition cursor-pointer"
              >
                <span>Demo Persona Switcher</span>
                <span
                  className={`font-bold ${
                    showDemoSwitcher ? "text-[#E04F26]" : "text-[#9A8E83]"
                  }`}
                >
                  {showDemoSwitcher ? "On" : "Off"}
                </span>
              </button>
            )}
          </div>
        </aside>

        {/* RIGHT MAIN CHAT & POLL WORKSPACE (Full-bleed on Mobile, Main Column on Desktop) */}
        <div className="relative flex flex-1 flex-col min-w-0 h-full bg-[#FAF6F0] overflow-hidden">
          {/* Mobile Sticky Header (< lg) */}
          <div className="lg:hidden">
            <ConstraintHeader
              roomName={room.name}
              profiles={profiles}
              constraints={constraints}
              kopiMood={kopiMood}
              isAnalyzing={isAnalyzing}
              isJudgeView={isJudgeView}
              activeUser={activeProfile}
              showDemoSwitcher={showDemoSwitcher}
              onToggleDemoSwitcher={() => setShowDemoSwitcher((v) => !v)}
              onOpenMidpoint={() => setShowMidpointModal(true)}
              onRemoveConstraint={handleRemoveConstraint}
              onToggleQuickTag={handleToggleQuickTag}
              onOpenProfiles={() => setShowProfilesModal(true)}
              onOpenQr={() => setShowQrModal(true)}
              onOpenDemoControls={() => setShowDemoModal(true)}
            />
          </div>

          {/* Clean Compact Desktop Top Bar (lg+) */}
          <header className="hidden lg:flex shrink-0 items-center justify-between gap-4 border-b border-[#E8DFD1] bg-white/95 px-6 py-3 backdrop-blur-sm">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-[#1F1A17]">
                  Group Chat &amp; Shortlist
                </span>
                {activeProfile && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FAD7C8] bg-[#FFF2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#B33714]">
                    <span>{activeProfile.avatar_emoji}</span>
                    <span>
                      {isJudgeView ? "Voting" : "Chatting"} as{" "}
                      {activeProfile.name}
                    </span>
                  </span>
                )}
              </div>

              {/* Vivid Desktop Top Status Lock Strip */}
              <div className="flex flex-wrap items-center gap-1.5">
                {hasMuisLock && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-700 bg-emerald-600 px-2 py-0.5 text-[10.5px] font-bold text-white">
                    <Lock className="h-2.5 w-2.5 shrink-0" />
                    <span>MUIS Halal Locked</span>
                  </span>
                )}
                {hasVegLock && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-lime-700 bg-lime-600 px-2 py-0.5 text-[10.5px] font-bold text-white">
                    {hasHardVegLock ? (
                      <Lock className="h-2.5 w-2.5 shrink-0" />
                    ) : (
                      <Leaf className="h-2.5 w-2.5 shrink-0" />
                    )}
                    <span>{vegModeLabel}</span>
                  </span>
                )}
                {extraSilentLocks.map((lock) => (
                  <span
                    key={`top-${lock}`}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10.5px] font-bold text-rose-800"
                  >
                    <ShieldBan className="h-2.5 w-2.5 shrink-0 text-rose-600" />
                    <span>{lock}</span>
                  </span>
                ))}
                {constraints.location_anchor && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-700 bg-sky-600 px-2 py-0.5 text-[10.5px] font-bold text-white">
                    {isMrtLocationAnchor ? (
                      <TrainFront className="h-2.5 w-2.5 shrink-0" />
                    ) : (
                      <MapPin className="h-2.5 w-2.5 shrink-0" />
                    )}
                    <span>{constraints.location_anchor}</span>
                  </span>
                )}
                {typeof constraints.budget_max_sgd === "number" &&
                  constraints.budget_max_sgd > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-900">
                      <Wallet className="h-2.5 w-2.5 shrink-0 text-amber-700" />
                      <span>&lt; ${constraints.budget_max_sgd}</span>
                    </span>
                  )}
                {(constraints.vetoed_cuisines ?? []).map((veto) => (
                  <span
                    key={`top-veto-${veto}`}
                    className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2 py-0.5 text-[10.5px] font-bold text-red-800"
                  >
                    <Ban className="h-2.5 w-2.5 shrink-0 text-red-600" />
                    <span>No {veto}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowMidpointModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700 hover:border-sky-300 hover:bg-sky-100 transition cursor-pointer"
              >
                <TrainFront className="h-3.5 w-3.5 text-sky-600" />
                <span>MRT Midpoint</span>
              </button>
              {isJudgeView && (
                <button
                  type="button"
                  onClick={() => setShowJoinPicker(true)}
                  className="rounded-full border border-[#FAD7C8] bg-[#FFF2EC] px-3 py-1.5 text-xs font-bold text-[#E04F26] hover:bg-[#FFE6DA] transition cursor-pointer"
                >
                  Switch Profile
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EDE4D8] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#1F1A17] hover:bg-[#F2EAE0] transition cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 text-[#E04F26]" />
                <span>QR Join</span>
              </button>
              {!isJudgeView && (
                <button
                  type="button"
                  onClick={() => setShowDemoModal(true)}
                  aria-label="Demo Controls"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EDE4D8] bg-[#FAF6F0] text-[#6E6259] hover:text-[#1F1A17] hover:bg-[#F2EAE0] transition cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              )}
            </div>
          </header>

          {/* Compact Mobile Voter Bar when joined via QR / direct link */}
          {isJudgeView && activeProfile && !showJoinPicker && (
            <div className="lg:hidden flex items-center justify-between border-b border-[#EFE7DA] bg-[#FFF2EC]/80 px-3.5 py-1.5 text-[11px] text-[#1F1A17]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span>{activeProfile.avatar_emoji}</span>
                Voting as <strong>{activeProfile.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setShowJoinPicker(true)}
                className="font-semibold text-[#E04F26] hover:text-[#C63D19] transition cursor-pointer"
              >
                Switch
              </button>
            </div>
          )}

          {/* Toast Banner */}
          <AnimatePresence>
            {toastMessage && (
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="pointer-events-none absolute left-3 right-3 top-[118px] lg:top-[72px] z-30 flex justify-center"
              >
                <div className="inline-flex items-center gap-2 rounded-full border border-[#E8DFD1] bg-[#1F1A17] px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
                  <RefreshCw className="h-3.5 w-3.5 text-[#FDE68A]" />
                  <span>{toastMessage}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Scrollable Chat + Poll Timeline */}
          <div className="flex-1 overflow-y-auto scroll-smooth">
            <div className="max-w-3xl mx-auto w-full px-4 lg:px-6 py-4 space-y-3.5">
          {isLoadingRoom ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-[#6E6259]">
              <KopiMascot mood="searching" size={48} />
              <p className="text-xs font-medium">Loading MakanLah!...</p>
            </div>
          ) : (
            <>
              {/* Clean Foodie.Id Empty State */}
              {messages.length === 0 && polls.length === 0 && !isSearching && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="my-5 rounded-[20px] border border-[#EDE4D8] bg-white p-5 text-center space-y-4 shadow-[0_2px_12px_rgba(31,26,23,0.06)]"
                >
                  <div className="flex justify-center">
                    <KopiMascot mood="idle" size={52} />
                  </div>

                  <div className="space-y-1">
                    <h2 className="text-base font-extrabold text-[#1F1A17]">
                      Where to makan?
                    </h2>
                    <p className="text-xs text-[#6E6259]">
                      Drop what you&apos;re craving — we&apos;ll find verified
                      spots everyone can eat at.
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-center gap-1.5 pt-0.5">
                    {STARTER_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => sendMessageContent(chip)}
                        disabled={isSending}
                        className="rounded-full border border-[#EDE4D8] bg-[#FAF6F0] px-3 py-1.5 text-xs font-medium text-[#1F1A17] transition hover:border-[#FAD7C8] hover:bg-[#FFF2EC] hover:text-[#E04F26] active:scale-95 cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Message & Poll Stream */}
              <AnimatePresence initial={false}>
                {messages.map((msg) => {
                  if (msg.message_type === "ai_nudge") {
                    const shield = extractShieldEvent(msg);
                    if (!shield) return null;
                    return (
                      <div key={msg.id}>
                        <VenueShieldCard
                          shield={shield}
                          onOpen3DMap={handleOpen3DMap}
                          onStartSwapPoll={handleStartSwapPoll}
                          isStartingPoll={isStartingSwapPoll}
                        />
                      </div>
                    );
                  }

                  if (msg.message_type === "poll") {
                    const pid = extractPollId(msg.content, polls, msg.id);
                    const matchedPoll = pid
                      ? polls.find((p) => p.id === pid)
                      : null;
                    if (!matchedPoll) return null;
                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ type: "spring", stiffness: 360, damping: 28 }}
                      >
                        {renderPollBlock(matchedPoll)}
                      </motion.div>
                    );
                  }

                  const sender =
                    profiles.find((p) => p.id === msg.sender_id) ??
                    resolveProfileByAlias(profiles, msg.sender_id);
                  const isMine =
                    msg.sender_id === activeUserId ||
                    (sender && sender.id === activeUserId);

                  return (
                    <motion.div
                      key={msg.id}
                      layout="position"
                      initial={{ opacity: 0, y: 10, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className={`flex flex-col ${
                        isMine ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`flex items-end gap-2 max-w-[84%] ${
                          isMine ? "flex-row-reverse" : "flex-row"
                        }`}
                      >
                        {!isMine && (
                          <div
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#E8DFD1] bg-white text-sm shadow-xs"
                            title={sender?.name ?? msg.sender_id}
                          >
                            {sender?.avatar_emoji ?? "💬"}
                          </div>
                        )}

                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-[0_2px_10px_rgba(31,26,23,0.05)] ${
                            isMine
                              ? "rounded-br-md bg-[#E04F26] text-white"
                              : "rounded-bl-md bg-white text-[#1F1A17] border border-[#EDE4D8]"
                          }`}
                        >
                          {!isMine && (
                            <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-bold text-[#6E6259]">
                              <span>{sender?.name ?? msg.sender_id}</span>
                              {isMuisHalalProfile(sender) && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                  <Lock className="h-2.5 w-2.5 shrink-0" />
                                  <span>MUIS Halal</span>
                                </span>
                              )}
                            </div>
                          )}
                          <p className="whitespace-pre-wrap break-words">
                            {msg.content}
                          </p>
                          <div
                            className={`mt-1 text-[9px] ${
                              isMine
                                ? "text-white/75 text-right"
                                : "text-[#9A8E83]"
                            }`}
                          >
                            {formatTime(msg.created_at)}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {/* Render any polls not linked to a poll message */}
              {orphanPolls.map((poll) => renderPollBlock(poll))}

              {/* Clean, Simple In-Thread Recommendation CTA */}
              <AnimatePresence>
                {showProactiveNudge && (
                  <motion.div
                    initial={{ opacity: 0, y: 12, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 380, damping: 28 }}
                    className="flex justify-center py-1"
                  >
                    <button
                      type="button"
                      onClick={() => handleRecommend({ useFallback: false })}
                      className="inline-flex items-center gap-2 rounded-full bg-[#E04F26] px-5 py-2.5 text-xs font-bold text-white shadow-[0_6px_20px_rgba(224,79,38,0.28)] transition hover:bg-[#C63D19] active:scale-95 cursor-pointer"
                    >
                      <span>Find Makan Spots</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Clean Grab-Style Loading Card */}
              <AnimatePresence>
                {isSearching && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                  >
                    <AiSearchSequence
                      locationLabel={resolvedZone.label}
                      muisCount={muisCount}
                      isReroll={isRerollSearch}
                      needsVegetarian={needsVeg}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <div ref={scrollEndRef} className="h-1" />
            </>
          )}
            </div>
          </div>

          {/* Bottom Composer + Optional Demo Persona Switcher */}
          <div className="shrink-0 border-t border-[#E8DFD1] bg-white px-3 lg:px-6 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="max-w-3xl mx-auto w-full space-y-2">
              {/* Contextual Quick Action Pills: MRT Midpoint + Anything Lah Breaker + Find Makan Spots */}
              {(showMrtMidpointBanner ||
                showAnythingLahBanner ||
                (!hasOpenOrConsensusPoll &&
                  !isSearching &&
                  textMessageCount >= 1)) && (
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {showMrtMidpointBanner && (
                      <button
                        type="button"
                        onClick={() => setShowMidpointModal(true)}
                        className="inline-flex min-h-[34px] max-w-full items-center gap-1.5 rounded-full border border-sky-700 bg-sky-600 px-3 py-1.5 text-[11.5px] font-bold text-white shadow-xs transition hover:bg-sky-700 active:scale-95 cursor-pointer"
                      >
                        <TrainFront className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          Meet halfway by MRT? (
                          {detectedMrtStations.slice(0, 2).join(" + ")})
                        </span>
                      </button>
                    )}

                    {showAnythingLahBanner && (
                      <button
                        type="button"
                        disabled={isDeciding || isSearching}
                        onClick={() => {
                          if (latestOpenPoll) {
                            handleDecideForUs(
                              latestOpenPoll.id,
                              "anything_lah"
                            );
                          } else {
                            handleRecommend({ useFallback: false });
                          }
                        }}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E04F26] to-[#F59E0B] px-3.5 py-1.5 text-[11.5px] font-extrabold text-white shadow-[0_6px_16px_-4px_rgba(224,79,38,0.45)] animate-pulse hover:animate-none active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        <span>
                          {isDeciding
                            ? "Breaking the loop..."
                            : "Anything Lah! Break the Loop ⚡"}
                        </span>
                      </button>
                    )}
                  </div>

                  {!hasOpenOrConsensusPoll &&
                    !isSearching &&
                    textMessageCount >= 1 && (
                      <button
                        type="button"
                        onClick={() => handleRecommend({ useFallback: false })}
                        className="ml-auto inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-[#E04F26] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#C63D19] active:scale-95 cursor-pointer"
                      >
                        <span>Find Makan Spots</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    )}
                </div>
              )}

              {/* Chat Input Form (Mobile-safe for 375px screens: Input + Voice Note + Send) */}
              <form
                onSubmit={handleSubmitForm}
                className="flex items-center gap-1.5 sm:gap-2 min-w-0"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={`Message as ${activeProfile?.name ?? "Wei Lin"}...`}
                  className="min-w-0 flex-1 rounded-full border border-[#EDE4D8] bg-[#FAF6F0] px-3.5 sm:px-4 py-2.5 text-[13px] text-[#1F1A17] placeholder:text-[#9A8E83] focus:border-[#E04F26] focus:bg-white focus:outline-none transition"
                />

                <VoiceNoteButton
                  onTranscript={handleVoiceTranscript}
                  disabled={isSending}
                  senderName={activeProfile?.name ?? "Wei Lin"}
                />

                <button
                  type="submit"
                  disabled={!inputText.trim() || isSending}
                  aria-label="Send message"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E04F26] text-white shadow-sm transition hover:bg-[#C63D19] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

              {/* Horizontal Scrollable Persona Switcher (Default ON for demo; toggleable via Header pill or Demo Controls) */}
              {!isJudgeView && showDemoSwitcher && profiles.length > 0 && (
                <div
                  className="flex w-full max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
                  aria-label="Switch active demo persona"
                >
                  {profiles.map((profile) => {
                    const isActive = profile.id === activeUserId;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => setActiveUserId(profile.id)}
                        className={`relative shrink-0 inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                          isActive
                            ? "text-[#E04F26]"
                            : "border border-transparent bg-[#FAF6F0] text-[#6E6259] hover:text-[#1F1A17]"
                        }`}
                      >
                        {isActive && (
                          <motion.div
                            layoutId="active-persona-pill"
                            transition={{
                              type: "spring",
                              stiffness: 420,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-full border border-[#FAD7C8] bg-[#FFF2EC]"
                          />
                        )}
                        <span className="relative z-10 leading-none">
                          {profile.avatar_emoji}
                        </span>
                        <span className="relative z-10 whitespace-nowrap">
                          {profile.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* QR Join Persona Picker Overlay (?join=1 or "Switch") */}
        <AnimatePresence>
          {showJoinPicker && !isLoadingRoom && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 flex items-end sm:items-center justify-center bg-[#1F1A17]/45 backdrop-blur-sm p-3"
            >
              <motion.div
                initial={{ y: 36, opacity: 0, scale: 0.96 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 36, opacity: 0, scale: 0.96 }}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                className="w-full max-w-[390px] overflow-hidden rounded-3xl border border-[#EDE4D8] bg-[#FAF6F0] shadow-2xl"
              >
                <div className="bg-white px-5 pt-5 pb-4 border-b border-[#EDE4D8] text-center space-y-2">
                  <div className="flex justify-center">
                    <KopiMascot mood="idle" size={44} />
                  </div>
                  <h3 className="text-base font-extrabold text-[#1F1A17]">
                    Choose your profile to vote
                  </h3>
                  <p className="text-xs text-[#6E6259]">
                    Tap your name below to join {room.name} live.
                  </p>
                </div>

                <div className="p-4 space-y-2 max-h-[52dvh] overflow-y-auto">
                  {profiles.map((profile) => {
                    const quickTags = getProfileQuickTags(profile);
                    const isSelected =
                      hasPickedJoinProfile && profile.id === activeUserId;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => handleSelectJoinProfile(profile)}
                        className={`flex w-full items-center justify-between gap-3 rounded-[20px] border bg-white px-3.5 py-3 text-left shadow-[0_2px_12px_rgba(31,26,23,0.06)] transition active:scale-[0.98] cursor-pointer ${
                          isSelected
                            ? "border-[#E04F26] ring-1 ring-[#FAD7C8]"
                            : "border-[#EDE4D8] hover:border-[#E04F26]/50 hover:bg-[#FFFDF9]"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FAF6F0] border border-[#EDE4D8] text-lg">
                            {profile.avatar_emoji}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#1F1A17] truncate">
                              {profile.name}
                            </div>
                            {quickTags.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {quickTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${getProfileTagClassName(tag)}`}
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {isSelected ? (
                          <Check className="h-4 w-4 text-[#E04F26] shrink-0" />
                        ) : (
                          <ArrowRight className="h-4 w-4 text-[#9A8E83] shrink-0" />
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setShowProfilesModal(true)}
                    className="mt-2 flex w-full min-h-[42px] items-center justify-center gap-1.5 rounded-[20px] border border-dashed border-[#FAD7C8] bg-[#FFF2EC] px-4 py-3 text-xs font-bold text-[#E04F26] transition hover:bg-[#FFE6DA] active:scale-[0.98] cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4 shrink-0" />
                    <span>Add yourself</span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modals & 3D Map Sheet */}
      <GroupProfilesModal
        open={showProfilesModal}
        onClose={() => setShowProfilesModal(false)}
        profiles={profiles}
        onAddProfile={handleAddProfile}
        onUpdateProfile={handleUpdateProfile}
        onRemoveProfile={handleRemoveProfile}
        isAddingProfile={isAddingProfile}
      />

      <QrJoinModal
        open={showQrModal}
        onClose={() => setShowQrModal(false)}
        roomName={room.name}
      />

      <DemoControlsModal
        open={showDemoModal}
        onClose={() => setShowDemoModal(false)}
        onResetRoom={handleResetRoom}
        onTriggerFallback={handleTriggerFallback}
        onFireDemoScript={handleFireDemoScript}
        showDemoSwitcher={showDemoSwitcher}
        onToggleDemoSwitcher={() => setShowDemoSwitcher((v) => !v)}
        profiles={profiles}
        activeUserId={activeUserId}
        onSelectProfile={handleSelectDemoProfile}
        mode={mode}
        hasGeminiKey={hasGeminiKey}
        hasGoogleMapsKey={hasGoogleMapsKey}
        isResetting={isResetting}
        isTriggeringFallback={isTriggeringFallback}
      />

      <MidpointPickerSheet
        open={showMidpointModal}
        onClose={() => setShowMidpointModal(false)}
        detectedStations={detectedMrtStations}
        onApplyMidpoint={handleApplyMidpoint}
      />

      <Map3DSheet
        open={map3dOpen}
        onClose={() => setMap3dOpen(false)}
        focusedOption={map3dFocused}
        allOptions={map3dOptions}
        hasGoogleMapsKey={hasGoogleMapsKey}
        googleMapsApiKey={runtimeMapsKey || undefined}
      />
    </main>
  );
}

export default MakanLahApp;
