"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeftRight,
  Ban,
  ChevronRight,
  Leaf,
  Loader2,
  Lock,
  MapPin,
  MoreHorizontal,
  QrCode,
  ShieldBan,
  Sparkles,
  TrainFront,
  Utensils,
  Wallet,
  X,
} from "lucide-react";
import type { ActiveConstraints, KopiMood, Profile } from "@/types/makanlah";
import { KopiMascot } from "./KopiMascot";

export type RemovableConstraintKey =
  | "location"
  | "budget"
  | "veto"
  | "vibe"
  | "veg"
  | "hawker";

export interface ConstraintHeaderProps {
  roomName: string;
  profiles: Profile[];
  constraints: ActiveConstraints;
  kopiMood: KopiMood;
  isAnalyzing: boolean;
  isJudgeView: boolean;
  hideDesktopBrand?: boolean;
  onOpenProfiles: () => void;
  onOpenQr: () => void;
  onOpenDemoControls: () => void;
  activeUser?: Profile | null;
  showDemoSwitcher?: boolean;
  onToggleDemoSwitcher?: () => void;
  onOpenMidpoint?: () => void;
  onRemoveConstraint?: (key: RemovableConstraintKey, value?: string) => void;
  onToggleQuickTag?: (tag: string) => void;
}

const QUICK_SG_TAGS = [
  { id: "Air-Con", label: "Air-Con" },
  { id: "Under $15", label: "Under $15" },
  { id: "Under $30", label: "Under $30" },
  { id: "Veg-Friendly", label: "Veg-Friendly" },
] as const;

function collectHardConstraints(
  constraints: ActiveConstraints,
  profiles: Profile[]
): Set<string> {
  const set = new Set<string>();
  const addNormalized = (raw: string) => {
    const up = raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
    if (!up || up === "NONE") return;
    if (up.includes("MUIS") || up.includes("HALAL")) {
      set.add("MUIS_HALAL");
    } else if (up.includes("VEG")) {
      set.add("VEGETARIAN");
    } else if (up.includes("NO_PORK") || up === "PORK_FREE") {
      set.add("NO_PORK");
    } else if (up.includes("NO_BEEF") || up === "BEEF_FREE") {
      set.add("NO_BEEF");
    } else if (up.includes("NO_SEAFOOD") || up === "SEAFOOD_FREE") {
      set.add("NO_SEAFOOD");
    }
  };

  if (Array.isArray(constraints.hard_constraints)) {
    constraints.hard_constraints.forEach((item) => addNormalized(String(item)));
  }

  for (const profile of profiles) {
    if (profile.halal_tier && profile.halal_tier.toUpperCase() !== "NONE") {
      addNormalized(profile.halal_tier);
    }
    const hc = profile.hard_constraints;
    if (Array.isArray(hc)) {
      hc.forEach((item) => addNormalized(String(item)));
    } else if (typeof hc === "string" && hc.trim()) {
      hc.split(",").forEach((item) => addNormalized(item));
    } else if (hc && typeof hc === "object") {
      Object.entries(hc).forEach(([k, v]) => {
        if (v) addNormalized(typeof v === "string" ? v : k);
      });
    }
  }

  return set;
}

export function ConstraintHeader({
  roomName,
  profiles,
  constraints,
  kopiMood,
  isAnalyzing,
  isJudgeView,
  hideDesktopBrand = false,
  onOpenProfiles,
  onOpenQr,
  onOpenDemoControls,
  activeUser,
  showDemoSwitcher = false,
  onToggleDemoSwitcher,
  onOpenMidpoint,
  onRemoveConstraint,
  onToggleQuickTag,
}: ConstraintHeaderProps) {
  const tapCountRef = useRef(0);
  const lastTapAtRef = useRef(0);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  const handleRoomIdentityTap = () => {
    const now = Date.now();
    if (now - lastTapAtRef.current < 480) {
      tapCountRef.current += 1;
    } else {
      tapCountRef.current = 1;
    }
    lastTapAtRef.current = now;

    if (singleTapTimerRef.current) {
      clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }

    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      onOpenDemoControls();
      return;
    }

    if (tapCountRef.current === 1) {
      singleTapTimerRef.current = setTimeout(() => {
        if (tapCountRef.current === 1) {
          tapCountRef.current = 0;
          onOpenProfiles();
        }
      }, 210);
    }
  };

  const hardSet = useMemo(
    () => collectHardConstraints(constraints, profiles),
    [constraints, profiles]
  );

  const hasMuisLock = hardSet.has("MUIS_HALAL");
  const hasVegLock = hardSet.has("VEGETARIAN");
  const hasNoPork = hardSet.has("NO_PORK");
  const hasNoBeef = hardSet.has("NO_BEEF");
  const hasNoSeafood = hardSet.has("NO_SEAFOOD");

  const isFullyVegetarian =
    hasVegLock || constraints.vegetarian_mode === "fully_vegetarian";
  const hasVegetarian = Boolean(
    hasVegLock ||
      constraints.needs_vegetarian ||
      (constraints.vegetarian_mode && constraints.vegetarian_mode !== "none")
  );

  const vetoedCuisines = Array.isArray(constraints.vetoed_cuisines)
    ? constraints.vetoed_cuisines
    : [];
  const desiredVibes = Array.isArray(constraints.desired_vibes)
    ? constraints.desired_vibes.slice(0, 4)
    : [];

  const hasAnyPills = Boolean(
    hasMuisLock ||
      hasVegetarian ||
      hasNoPork ||
      hasNoBeef ||
      hasNoSeafood ||
      constraints.location_anchor ||
      (typeof constraints.budget_max_sgd === "number" &&
        constraints.budget_max_sgd > 0) ||
      vetoedCuisines.length > 0 ||
      constraints.wants_hawker ||
      desiredVibes.length > 0
  );

  const isMrtLocation = Boolean(
    constraints.location_anchor &&
      /\b(mrt|midpoint|interchange|station)\b/i.test(constraints.location_anchor)
  );

  const showPersonaPill = Boolean(
    !isJudgeView && activeUser && onToggleDemoSwitcher
  );
  const showInteractiveStrip = Boolean(showPersonaPill || onToggleQuickTag);

  const memberCount = profiles.length || 3;
  const displayTitle = roomName?.trim() || "MakanLah!";

  const isQuickTagActive = (tag: string): boolean => {
    const lower = tag.toLowerCase();
    if (lower === "air-con") {
      return desiredVibes.some((v) => v.toLowerCase().includes("air-con") || v.toLowerCase().includes("aircon"));
    }
    if (lower === "under $15") {
      return constraints.budget_max_sgd === 15;
    }
    if (lower === "under $30") {
      return constraints.budget_max_sgd === 30;
    }
    if (lower === "veg-friendly") {
      return hasVegetarian;
    }
    return false;
  };

  return (
    <header className="sticky top-0 z-30 shrink-0 bg-white/95 backdrop-blur-md border-b border-[#E8DFD1] shadow-[0_2px_12px_rgba(31,26,23,0.06)]">
      {/* Top Row: Brand Identity + Compact Mobile-Safe Actions */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-3.5 lg:px-6 lg:py-3">
        <button
          type="button"
          onClick={handleRoomIdentityTap}
          className={`group flex min-w-0 flex-1 items-center gap-2 rounded-2xl px-1 py-0.5 text-left transition-colors hover:bg-[#FAF6F0] active:scale-[0.99] cursor-pointer ${
            hideDesktopBrand ? "lg:hidden" : ""
          }`}
          aria-label="Open group profiles"
        >
          <div className="flex shrink-0 items-center justify-center rounded-xl bg-[#FFF2EC] p-0.5 border border-[#FAD7C8]">
            <KopiMascot mood={kopiMood} size={34} />
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] sm:text-[16px] font-extrabold tracking-tight text-[#1F1A17] leading-tight">
              {displayTitle}
            </h1>
            <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E6259] group-hover:text-[#E04F26] transition-colors">
              <span className="truncate">{memberCount} members</span>
              <span aria-hidden="true">·</span>
              <span>Profiles</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </div>
          </div>
        </button>

        {hideDesktopBrand && (
          <div className="hidden lg:flex min-w-0 flex-1 items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] font-bold tracking-tight text-[#1F1A17]">
                Group Chat &amp; Polls
              </p>
              <button
                type="button"
                onClick={handleRoomIdentityTap}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#6E6259] hover:text-[#E04F26] transition-colors cursor-pointer"
              >
                <span>{memberCount} members</span>
                <span aria-hidden="true">·</span>
                <span>Manage profiles</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {/* Right Controls: Sized cleanly for 375px-430px viewports */}
        <div className="flex shrink-0 items-center gap-1.5">
          {onOpenMidpoint && (
            <button
              type="button"
              onClick={onOpenMidpoint}
              title="Calculate fair MRT midpoint"
              aria-label="Open MRT Midpoint Calculator"
              className="inline-flex h-9 items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 text-[11.5px] font-bold text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-95 cursor-pointer"
            >
              <TrainFront className="h-3.5 w-3.5 shrink-0 text-sky-600" />
              <span>MRT</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenQr}
            title="Scan QR to join & vote"
            aria-label="Open QR Join modal"
            className="inline-flex h-9 items-center gap-1 rounded-full border border-[#E8DFD1] bg-[#FAF6F0] px-2.5 sm:px-3 text-[11.5px] font-bold text-[#1F1A17] transition-all hover:border-[#FAD7C8] hover:bg-[#FFF2EC] hover:text-[#E04F26] active:scale-95 cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 shrink-0 text-[#E04F26]" />
            <span>QR</span>
          </button>

          {!isJudgeView && (
            <button
              type="button"
              onClick={onOpenDemoControls}
              title="Demo Controls"
              aria-label="Open Demo Controls"
              className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all active:scale-95 cursor-pointer ${
                showDemoSwitcher
                  ? "border-[#FAD7C8] bg-[#FFF2EC] text-[#E04F26]"
                  : "border-[#E8DFD1] bg-white text-[#6E6259] hover:border-[#D8CBB8] hover:bg-[#FAF6F0] hover:text-[#1F1A17]"
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
              {showDemoSwitcher && (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#E04F26] ring-2 ring-white"
                />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Mobile 1-Tap Persona Switcher & Quick SG Tags Strip */}
      {showInteractiveStrip && (
        <div
          className={`border-t border-[#F2EAE0] bg-white px-3 py-1.5 sm:px-3.5 lg:px-6 ${
            hideDesktopBrand ? "lg:hidden" : ""
          }`}
        >
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            {showPersonaPill && activeUser && onToggleDemoSwitcher && (
              <button
                type="button"
                onClick={onToggleDemoSwitcher}
                aria-pressed={showDemoSwitcher}
                aria-label={`Active persona ${activeUser.name}. Tap to toggle persona switcher.`}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-all active:scale-95 cursor-pointer ${
                  showDemoSwitcher
                    ? "border-[#C63D19] bg-[#E04F26] text-white shadow-xs"
                    : "border-[#FAD7C8] bg-[#FFF2EC] text-[#B33714] hover:bg-[#FFE6DA]"
                }`}
              >
                <span className="leading-none">{activeUser.avatar_emoji}</span>
                <span className="max-w-[96px] truncate">{activeUser.name}</span>
                <ArrowLeftRight className="h-3 w-3 shrink-0 opacity-90" />
              </button>
            )}

            {onToggleQuickTag && (
              <>
                {showPersonaPill && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-px shrink-0 bg-[#E8DFD1]"
                  />
                )}
                {QUICK_SG_TAGS.map((tag) => {
                  const active = isQuickTagActive(tag.id);
                  const activeStyle =
                    tag.id === "Veg-Friendly"
                      ? "border-lime-700 bg-lime-600 text-white shadow-xs"
                      : tag.id === "Under $15" || tag.id === "Under $30"
                        ? "border-amber-500 bg-amber-500 text-white shadow-xs"
                        : "border-violet-700 bg-violet-600 text-white shadow-xs";

                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => onToggleQuickTag(tag.id)}
                      aria-pressed={active}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all active:scale-95 cursor-pointer ${
                        active
                          ? activeStyle
                          : "border-[#E8DFD1] bg-[#FAF6F0] text-[#5C5149] hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800"
                      }`}
                    >
                      <span>{tag.label}</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}

      {/* High-Contrast Colorful Active Constraint Locks & Meal Filter Strip */}
      {(hasAnyPills || isAnalyzing) && (
        <div
          className={`border-t border-[#EDE3D5] bg-[#FAF6F0] px-3 py-2 sm:px-3.5 lg:px-6 ${
            hideDesktopBrand ? "lg:hidden" : ""
          }`}
        >
          <div
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto"
            aria-label="Active meal locks and filters"
          >
            <AnimatePresence mode="popLayout">
              {hasMuisLock && (
                <motion.button
                  key="lock-muis"
                  type="button"
                  onClick={onOpenProfiles}
                  title="Hard dietary lock from group profile — tap to view members"
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ type: "spring", stiffness: 460, damping: 30 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-700 bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs cursor-pointer hover:bg-emerald-700 transition-colors"
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>MUIS Halal Locked</span>
                </motion.button>
              )}

              {hasVegetarian && (
                <motion.span
                  key={`veg-${isFullyVegetarian ? "full" : "opts"}`}
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ type: "spring", stiffness: 460, damping: 30 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-lime-700 bg-lime-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs"
                >
                  {hasVegLock ? (
                    <Lock className="h-3 w-3 shrink-0" />
                  ) : (
                    <Leaf className="h-3 w-3 shrink-0" />
                  )}
                  <span>
                    {isFullyVegetarian ? "100% Veg Locked" : "Veg Options"}
                  </span>
                  {!hasVegLock && onRemoveConstraint && (
                    <button
                      type="button"
                      onClick={() => onRemoveConstraint("veg")}
                      aria-label="Remove vegetarian filter"
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/35 transition cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </motion.span>
              )}

              {hasNoPork && (
                <motion.button
                  key="lock-no-pork"
                  type="button"
                  onClick={onOpenProfiles}
                  title="Hard dietary lock from group profile"
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800 cursor-pointer hover:bg-rose-200/80 transition-colors"
                >
                  <ShieldBan className="h-3 w-3 shrink-0 text-rose-600" />
                  <span>No Pork</span>
                  <Lock className="h-2.5 w-2.5 shrink-0 text-rose-500" />
                </motion.button>
              )}

              {hasNoBeef && (
                <motion.button
                  key="lock-no-beef"
                  type="button"
                  onClick={onOpenProfiles}
                  title="Hard dietary lock from group profile"
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800 cursor-pointer hover:bg-rose-200/80 transition-colors"
                >
                  <ShieldBan className="h-3 w-3 shrink-0 text-rose-600" />
                  <span>No Beef</span>
                  <Lock className="h-2.5 w-2.5 shrink-0 text-rose-500" />
                </motion.button>
              )}

              {hasNoSeafood && (
                <motion.button
                  key="lock-no-seafood"
                  type="button"
                  onClick={onOpenProfiles}
                  title="Hard dietary lock from group profile"
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-800 cursor-pointer hover:bg-rose-200/80 transition-colors"
                >
                  <ShieldBan className="h-3 w-3 shrink-0 text-rose-600" />
                  <span>No Seafood</span>
                  <Lock className="h-2.5 w-2.5 shrink-0 text-rose-500" />
                </motion.button>
              )}

              {constraints.location_anchor && (
                <motion.span
                  key={`loc-${constraints.location_anchor}`}
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ type: "spring", stiffness: 460, damping: 30 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-700 bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs"
                >
                  {isMrtLocation ? (
                    <TrainFront className="h-3 w-3 shrink-0" />
                  ) : (
                    <MapPin className="h-3 w-3 shrink-0" />
                  )}
                  <span>{constraints.location_anchor}</span>
                  {onRemoveConstraint && (
                    <button
                      type="button"
                      onClick={() =>
                        onRemoveConstraint(
                          "location",
                          constraints.location_anchor ?? undefined
                        )
                      }
                      aria-label={`Remove ${constraints.location_anchor} location filter`}
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/35 transition cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </motion.span>
              )}

              {typeof constraints.budget_max_sgd === "number" &&
                constraints.budget_max_sgd > 0 && (
                  <motion.span
                    key={`budget-${constraints.budget_max_sgd}`}
                    layout
                    initial={{ opacity: 0, scale: 0.88 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.88 }}
                    transition={{ type: "spring", stiffness: 460, damping: 30 }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 shadow-2xs"
                  >
                    <Wallet className="h-3 w-3 shrink-0 text-amber-700" />
                    <span>&lt; ${constraints.budget_max_sgd}</span>
                    {onRemoveConstraint && (
                      <button
                        type="button"
                        onClick={() =>
                          onRemoveConstraint(
                            "budget",
                            String(constraints.budget_max_sgd)
                          )
                        }
                        aria-label="Remove budget filter"
                        className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-amber-200/90 text-amber-900 hover:bg-amber-300 transition cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </motion.span>
                )}

              {vetoedCuisines.map((cuisine) => (
                <motion.span
                  key={`veto-${cuisine.toLowerCase()}`}
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ type: "spring", stiffness: 460, damping: 30 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-300 bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-800"
                >
                  <Ban className="h-3 w-3 shrink-0 text-red-600" />
                  <span>No {cuisine}</span>
                  {onRemoveConstraint && (
                    <button
                      type="button"
                      onClick={() => onRemoveConstraint("veto", cuisine)}
                      aria-label={`Remove No ${cuisine} filter`}
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-red-200/80 text-red-800 hover:bg-red-300 transition cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </motion.span>
              ))}

              {constraints.wants_hawker && (
                <motion.span
                  key="wants-hawker"
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ type: "spring", stiffness: 460, damping: 30 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-300 bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-800"
                >
                  <Utensils className="h-3 w-3 shrink-0 text-indigo-600" />
                  <span>Hawker</span>
                  {onRemoveConstraint && (
                    <button
                      type="button"
                      onClick={() => onRemoveConstraint("hawker")}
                      aria-label="Remove Hawker filter"
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-indigo-200/80 text-indigo-800 hover:bg-indigo-300 transition cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </motion.span>
              )}

              {desiredVibes.map((vibe) => (
                <motion.span
                  key={`vibe-${vibe.toLowerCase()}`}
                  layout
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ type: "spring", stiffness: 460, damping: 30 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-300 bg-violet-100 px-2.5 py-1 text-[11px] font-bold text-violet-800"
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-violet-600" />
                  <span>{vibe}</span>
                  {onRemoveConstraint && (
                    <button
                      type="button"
                      onClick={() => onRemoveConstraint("vibe", vibe)}
                      aria-label={`Remove ${vibe} vibe filter`}
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-violet-200/80 text-violet-800 hover:bg-violet-300 transition cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </motion.span>
              ))}

              {isAnalyzing && (
                <motion.span
                  key="analyzing-pill"
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FAD7C8] bg-[#FFF2EC] px-2.5 py-1 text-[11px] font-semibold text-[#C63D19]"
                >
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                  <span>Syncing filters</span>
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
    </header>
  );
}

export default ConstraintHeader;
