"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Ban,
  Box,
  CalendarCheck,
  Check,
  ChevronLeft,
  Clock,
  Coffee,
  ExternalLink,
  Flame,
  Footprints,
  Heart,
  MapPin,
  Salad,
  ShieldCheck,
  Soup,
  Sparkles,
  ThumbsDown,
  Utensils,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type {
  PollOption,
  PollVote,
  Profile,
  VoteType,
} from "@/types/makanlah";
import { buildWalkingDirectionsUrl } from "@/lib/sg-zones";
import { sanitizeMapsUri } from "@/lib/url-safety";

export type VenueOption = PollOption;
export type VoteValue = VoteType;

export interface VenueDetailSheetProps {
  venue: VenueOption | null;
  onClose: () => void;
  votes: PollVote[];
  profiles: Profile[];
  activeUserId: string;
  isDecided: boolean;
  onVote: (vote: VoteValue) => void;
  onSoloPick?: () => void;
  onPassVeto?: () => void;
  onOpen3DMap?: () => void;
  isVoting?: boolean;
  isPassed?: boolean;
}

type VenueExtended = VenueOption & {
  muis_verified_as_of?: string | null;
};

function getCuisineIcon(venue: VenueOption) {
  const lower = `${venue.cuisine} ${venue.name}`.toLowerCase();
  if (venue.is_fully_vegetarian || lower.includes("veg") || lower.includes("salad")) {
    return Salad;
  }
  if (
    lower.includes("ramen") ||
    lower.includes("thai") ||
    lower.includes("mee") ||
    lower.includes("soup") ||
    lower.includes("laksa") ||
    lower.includes("noodle") ||
    lower.includes("pho")
  ) {
    return Soup;
  }
  if (
    lower.includes("satay") ||
    lower.includes("grill") ||
    lower.includes("sambal") ||
    lower.includes("bbq") ||
    lower.includes("spicy") ||
    lower.includes("mala")
  ) {
    return Flame;
  }
  if (lower.includes("cafe") || lower.includes("kopi") || lower.includes("coffee")) {
    return Coffee;
  }
  return UtensilsCrossed;
}

export function VenueDetailSheet({
  venue,
  onClose,
  votes,
  profiles,
  activeUserId,
  isDecided,
  onVote,
  onPassVeto,
  onOpen3DMap,
  isVoting = false,
  isPassed = false,
}: VenueDetailSheetProps) {
  const [stallFilter, setStallFilter] = useState<"all" | "halal" | "non_halal">("all");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setStallFilter("all");
  }, [venue?.id]);

  useEffect(() => {
    if (!venue) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [venue, onClose]);

  const venueVotes = useMemo(() => {
    if (!venue) return [];
    return votes.filter((v) => v.option_id === venue.id);
  }, [votes, venue]);

  const myVote = useMemo(
    () => venueVotes.find((v) => v.user_id === activeUserId)?.vote ?? null,
    [venueVotes, activeUserId]
  );

  const positiveVotes = useMemo(
    () => venueVotes.filter((v) => v.vote === "yes" || v.vote === "love"),
    [venueVotes]
  );

  const muisStalls = useMemo(
    () => (venue?.hawker_stalls ?? []).filter((s) => s.is_muis_halal),
    [venue?.hawker_stalls]
  );

  const nonHalalStalls = useMemo(
    () => (venue?.hawker_stalls ?? []).filter((s) => !s.is_muis_halal),
    [venue?.hawker_stalls]
  );

  const visibleStalls = useMemo(() => {
    const all = venue?.hawker_stalls ?? [];
    if (stallFilter === "halal") return muisStalls;
    if (stallFilter === "non_halal") return nonHalalStalls;
    return all;
  }, [venue?.hawker_stalls, stallFilter, muisStalls, nonHalalStalls]);

  if (!mounted) return null;

  const venueExt = venue as VenueExtended | null;
  const isMuis = venue?.badge_type === "muis_verified";
  const isMixedHawker = venue?.badge_type === "mixed_hawker";
  const certNumber = venue?.muis_cert_number?.trim() || null;
  const verifiedDateLabel = venueExt?.muis_verified_as_of?.trim()
    ? `Verified ${venueExt.muis_verified_as_of.trim()}`
    : venue?.muis_expiry?.trim()
      ? `Valid thru ${venue.muis_expiry.trim()}`
      : null;

  const fitPct = venue?.decision_verification?.group_fit_pct;
  const signatureDishes = Array.isArray(venue?.signature_dishes)
    ? venue.signature_dishes.map((d) => d.trim()).filter(Boolean)
    : [];
  const vibeTags = Array.isArray(venue?.vibe_tags)
    ? venue.vibe_tags.map((t) => t.trim()).filter(Boolean).slice(0, 5)
    : [];

  const safeMapsUri = venue
    ? sanitizeMapsUri(
        venue.maps_url,
        `${venue.name} ${venue.address || "Singapore"}`
      )
    : "";

  const safeWalkUri = venue
    ? sanitizeMapsUri(
        buildWalkingDirectionsUrl(
          venue.name,
          venue.lat,
          venue.lng,
          venue.nearest_mrt
        ),
        `${venue.name} ${venue.address || "Singapore"}`
      )
    : "";

  const totalMembers = Math.max(profiles.length, 1);
  const supportPct = Math.min(
    100,
    Math.round((positiveVotes.length / totalMembers) * 100)
  );

  const CuisineIcon = venue ? getCuisineIcon(venue) : UtensilsCrossed;

  const sheetContent = (
    <AnimatePresence>
      {venue && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="venue-detail-title"
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center p-0 md:p-6"
        >
          {/* Warm Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1F1A17]/50 backdrop-blur-[2px]"
          />

          {/* Foodie.Id Rich Venue Sheet */}
          <motion.div
            initial={{ opacity: 0, y: 48, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 390, damping: 34 }}
            className="relative z-10 flex max-h-[92dvh] md:max-h-[88dvh] w-full max-w-[480px] md:max-w-[540px] flex-col overflow-hidden rounded-t-[28px] md:rounded-[28px] border border-[#E8DFD1] bg-[#FFFFFF] shadow-[0_24px_64px_rgba(31,26,23,0.28)]"
          >
            {/* Curved Terracotta / Emerald Hero Header */}
            <div
              className={`relative flex shrink-0 flex-col items-center justify-center px-5 pb-10 pt-5 text-white ${
                isMuis
                  ? "bg-gradient-to-br from-[#0F6831] via-[#15803D] to-[#1D944B]"
                  : "bg-gradient-to-br from-[#B83915] via-[#E04F26] to-[#EB6B34]"
              }`}
            >
              {/* Mobile Drag Handle */}
              <div className="mb-2 h-1 w-10 rounded-full bg-white/30 md:hidden" />

              {/* Top-left Back / Close */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close venue details"
                className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" strokeWidth={2.2} />
              </button>

              {/* Top-right 3D Map + Maps Shortcuts */}
              <div className="absolute right-4 top-4 flex items-center gap-1.5">
                {onOpen3DMap && (
                  <button
                    type="button"
                    onClick={onOpen3DMap}
                    aria-label={`Fly to ${venue.name} in 3D`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/18 px-3 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/28 active:scale-95 cursor-pointer"
                  >
                    <Box className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    <span>Fly in 3D</span>
                  </button>
                )}

                <a
                  href={safeMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${venue.name} in Google Maps`}
                  title="Open in Google Maps"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/18 text-white backdrop-blur-sm transition hover:bg-white/28 active:scale-95"
                >
                  <ExternalLink className="h-4 w-4" strokeWidth={2} />
                </a>
              </div>

              {/* Center Cuisine Emblem */}
              <div className="mt-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/18 shadow-inner ring-1 ring-white/20 backdrop-blur-sm">
                <CuisineIcon className="h-8 w-8 text-white" strokeWidth={1.9} />
              </div>

              {/* Nearest MRT / Location Pill */}
              {(venue.nearest_mrt || venue.postal_code) && (
                <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-black/18 px-3 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-xs">
                  <MapPin className="h-3 w-3" strokeWidth={2} />
                  {venue.nearest_mrt
                    ? venue.walking_mins
                      ? `${venue.walking_mins} min walk from ${venue.nearest_mrt}`
                      : `Near ${venue.nearest_mrt}`
                    : `Singapore ${venue.postal_code}`}
                </span>
              )}
            </div>

            {/* Rising Asymmetric Curved Sheet Body */}
            <div className="relative -mt-6 flex-1 overflow-y-auto rounded-tl-[32px] rounded-tr-[18px] bg-[#FFFFFF] px-5 pb-5 pt-6 shadow-[0_-10px_24px_-12px_rgba(31,26,23,0.18)] space-y-4">
              {/* Top Badges + Calibrated % Fit */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isMuis ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#15803D]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" />
                      Halal · MUIS Certified
                    </span>
                  ) : isMixedHawker ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                      <Utensils className="h-3.5 w-3.5 text-amber-700" />
                      Mixed Hawker
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E8DFD1] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#6E6259]">
                      <MapPin className="h-3 w-3" />
                      {venue.badge_label || "Verified Spot"}
                    </span>
                  )}

                  {venue.is_fully_vegetarian ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-[11px] font-bold text-green-700">
                      🌱 100% Veg
                    </span>
                  ) : venue.has_vegetarian_options ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
                      🥗 Veg Options
                    </span>
                  ) : null}

                  {isPassed && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-600">
                      <Ban className="h-3 w-3" />
                      Passed
                    </span>
                  )}
                </div>

                {typeof fitPct === "number" && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FAD7C8] bg-[#FFF2EC] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#E04F26]">
                    <Sparkles className="h-3 w-3" />
                    {Math.round(fitPct)}% fit
                  </span>
                )}
              </div>

              {/* MUIS Certificate Detail Strip */}
              {isMuis && (certNumber || verifiedDateLabel || venue.muis_cert_type) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-[11px] text-emerald-900">
                  <div className="flex flex-wrap items-center gap-2">
                    {certNumber && (
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-[#15803D]">
                        Cert #{certNumber.replace(/^#/, "")}
                      </span>
                    )}
                    {venue.muis_cert_type && (
                      <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 border border-emerald-200/70">
                        {venue.muis_cert_type}
                      </span>
                    )}
                    {verifiedDateLabel && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CalendarCheck className="h-3 w-3" />
                        {verifiedDateLabel}
                      </span>
                    )}
                  </div>

                  <a
                    href="https://www.muis.gov.sg/halal/halal-eating-establishments/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-bold text-[#15803D] underline decoration-emerald-400/70 hover:text-emerald-900"
                  >
                    MUIS Registry
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              )}

              {/* Venue Title, Cuisine & Vibe Tags */}
              <div>
                <h2
                  id="venue-detail-title"
                  className="text-[21px] font-extrabold tracking-tight text-[#1F1A17] leading-snug"
                >
                  {venue.name}
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-[#6E6259]">
                  {venue.cuisine}
                </p>

                {vibeTags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {vibeTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[#EDE4D8] bg-[#FAF6F0] px-2.5 py-0.5 text-[10px] font-semibold text-[#6E6259]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Logistics Card: Price, Hours, Walk Time, Full Address */}
              <div className="rounded-2xl border border-[#EDE4D8] bg-[#FAF6F0] p-3.5 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="rounded-xl bg-white border border-[#EFE7DA] px-3 py-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#9A8E83]">
                      Price
                    </span>
                    <span className="mt-0.5 block text-xs font-extrabold text-[#1F1A17]">
                      {venue.price_signal || "Moderate"}
                    </span>
                  </div>

                  <div className="rounded-xl bg-white border border-[#EFE7DA] px-3 py-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#9A8E83]">
                      <Clock className="h-3 w-3" />
                      Hours
                    </span>
                    <span className="mt-0.5 block text-xs font-bold text-[#1F1A17] truncate" title={venue.opening_hours}>
                      {venue.opening_hours || "Check Maps"}
                    </span>
                  </div>

                  <div className="rounded-xl bg-white border border-[#EFE7DA] px-3 py-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#9A8E83]">
                      <Footprints className="h-3 w-3" />
                      Walk Time
                    </span>
                    <span className="mt-0.5 block text-xs font-bold text-[#1F1A17] truncate">
                      {venue.walking_mins
                        ? `${venue.walking_mins} min`
                        : "Nearby"}
                      {venue.nearest_mrt ? ` · ${venue.nearest_mrt}` : ""}
                    </span>
                  </div>
                </div>

                {venue.address && (
                  <p className="flex items-start gap-1.5 text-xs text-[#463D36] leading-relaxed">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E04F26]" />
                    <span>
                      {venue.address}
                      {venue.postal_code && !venue.address.includes(venue.postal_code)
                        ? `, Singapore ${venue.postal_code}`
                        : ""}
                    </span>
                  </p>
                )}

                {/* Direct Map / Walk / 3D Links */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {onOpen3DMap && (
                    <button
                      type="button"
                      onClick={onOpen3DMap}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#FAD7C8] bg-[#FFF2EC] px-3.5 py-1.5 text-xs font-bold text-[#E04F26] transition hover:bg-[#FFE6DA] active:scale-95 cursor-pointer"
                    >
                      <Box className="h-3.5 w-3.5 shrink-0" />
                      <span>Fly in 3D</span>
                    </button>
                  )}

                  <a
                    href={safeMapsUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E8DFD1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1F1A17] transition hover:border-[#DFD4C4] hover:bg-[#FFFDF9]"
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#E04F26]" />
                    <span>Google Maps</span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                  </a>

                  <a
                    href={safeWalkUri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E8DFD1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#6E6259] transition hover:border-[#DFD4C4] hover:text-[#1F1A17]"
                  >
                    <Footprints className="h-3.5 w-3.5 shrink-0" />
                    <span>Walking Route</span>
                  </a>
                </div>
              </div>

              {/* Full Why It Works Rationale */}
              {venue.why_it_works && (
                <div className="rounded-2xl border border-[#FAD7C8]/80 bg-[#FFF7F2] px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#E04F26]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Why It Works For Your Group
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#2C241F]">
                    {venue.why_it_works}
                  </p>
                </div>
              )}

              {/* Signature Dishes */}
              {signatureDishes.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E6259]">
                    Signature Dishes
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {signatureDishes.map((dish) => (
                      <span
                        key={dish}
                        className="inline-flex items-center gap-1 rounded-full border border-[#EDE4D8] bg-[#FAF6F0] px-3 py-1 text-xs font-semibold text-[#1F1A17]"
                      >
                        <Utensils className="h-3 w-3 text-[#E04F26]" />
                        {dish}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Hawker Stall Directory (when hawker_stalls present) */}
              {venue.hawker_stalls && venue.hawker_stalls.length > 0 && (
                <div className="rounded-2xl border border-[#EDE4D8] bg-[#FAF6F0] overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8DFD1] px-3.5 py-2.5">
                    <div>
                      <h3 className="text-xs font-extrabold text-[#1F1A17] flex items-center gap-1.5">
                        <Utensils className="h-3.5 w-3.5 text-amber-700" />
                        Hawker Stall Directory ({venue.hawker_stalls.length})
                      </h3>
                      <p className="text-[11px] text-[#6E6259] mt-0.5">
                        {muisStalls.length} Halal (MUIS) · {nonHalalStalls.length} Non-Halal
                      </p>
                    </div>

                    {muisStalls.length > 0 && nonHalalStalls.length > 0 && (
                      <div className="inline-flex rounded-full border border-[#E8DFD1] bg-white p-0.5 text-[10px] font-bold">
                        {(
                          [
                            { id: "all", label: "All" },
                            { id: "halal", label: "Halal" },
                            { id: "non_halal", label: "Non-Halal" },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStallFilter(tab.id)}
                            className={`inline-flex min-h-[40px] items-center justify-center rounded-full px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                              stallFilter === tab.id
                                ? tab.id === "halal"
                                  ? "bg-[#15803D] text-white"
                                  : "bg-[#1F1A17] text-white"
                                : "text-[#6E6259] hover:text-[#1F1A17]"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="divide-y divide-[#EFE7DA] bg-white max-h-60 overflow-y-auto">
                    {visibleStalls.map((stall, sIdx) => (
                      <div
                        key={`${stall.stall_name}-${stall.unit_no ?? sIdx}`}
                        className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {stall.is_muis_halal ? (
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-bold text-[#15803D]">
                                <ShieldCheck className="h-2.5 w-2.5" />
                                Halal (MUIS)
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded bg-stone-100 border border-stone-200 px-1.5 py-0.5 text-[9px] font-semibold text-stone-600">
                                Non-Halal
                              </span>
                            )}
                            <span className="font-bold text-[#1F1A17]">
                              {stall.stall_name}
                            </span>
                            {stall.unit_no && (
                              <span className="font-mono text-[10px] text-[#9A8E83]">
                                {stall.unit_no}
                              </span>
                            )}
                          </div>
                          {(stall.signature_dish || stall.cuisine) && (
                            <p className="text-[11px] text-[#6E6259]">
                              {[stall.cuisine, stall.signature_dish]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </div>
                        {typeof stall.avg_price_sgd === "number" && (
                          <span className="shrink-0 rounded-full bg-[#FAF6F0] border border-[#EDE4D8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#463D36]">
                            ~${stall.avg_price_sgd.toFixed(0)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Voter Breakdown + Pass/Veto */}
              <div className="rounded-2xl border border-[#EDE4D8] bg-[#FAF6F0] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-extrabold text-[#1F1A17]">
                      Group Votes
                    </span>
                    <span className="rounded-full bg-white border border-[#E8DFD1] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#E04F26]">
                      {positiveVotes.length}/{totalMembers} keen
                    </span>
                  </div>

                  {!isDecided && onPassVeto && (
                    <button
                      type="button"
                      disabled={isVoting}
                      onClick={() => {
                        onPassVeto();
                        onClose();
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E8DFD1] bg-white px-3 py-1.5 text-xs font-semibold text-[#6E6259] transition hover:border-red-200 hover:bg-red-50 hover:text-[#E04F26] active:scale-95 disabled:opacity-40 cursor-pointer"
                    >
                      <ThumbsDown className="h-3.5 w-3.5 shrink-0" />
                      <span>{isPassed ? "Passed" : "Pass / Veto"}</span>
                    </button>
                  )}
                </div>

                {/* Support Progress Bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8DFD1]">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isMuis ? "bg-[#15803D]" : "bg-[#E04F26]"
                    }`}
                    style={{ width: `${supportPct}%` }}
                  />
                </div>

                {/* Live Voter Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {profiles.map((profile) => {
                    const pv = venueVotes.find((v) => v.user_id === profile.id);
                    const isMe = profile.id === activeUserId;
                    return (
                      <div
                        key={profile.id}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition ${
                          pv?.vote === "love"
                            ? "border-[#FAD7C8] bg-[#FFF2EC] text-[#E04F26]"
                            : pv?.vote === "yes"
                              ? "border-emerald-200 bg-emerald-50 text-[#15803D]"
                              : pv?.vote === "no"
                                ? "border-stone-200 bg-stone-100 text-stone-500 line-through"
                                : "border-[#E8DFD1] bg-white text-[#9A8E83]"
                        }`}
                      >
                        <span>{profile.avatar_emoji}</span>
                        <span>
                          {profile.name.split(" ")[0]}
                          {isMe ? " (You)" : ""}
                        </span>
                        {pv?.vote === "love" && <span aria-label="Loved">❤️</span>}
                        {pv?.vote === "yes" && (
                          <Check className="h-3 w-3 text-[#15803D]" />
                        )}
                        {pv?.vote === "no" && (
                          <X className="h-3 w-3 text-stone-500" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Pinned Tactile Footer CTA */}
            <div className="shrink-0 border-t border-[#EFE7DA] bg-[#FFFFFF] px-4 sm:px-5 py-3.5">
              {isDecided ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D]">
                    <Check className="h-4 w-4 shrink-0" />
                    <span>Poll Decided · Voting Closed</span>
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#15803D] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#116932] active:scale-95 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isVoting}
                    onClick={() => onVote("no")}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      myVote === "no"
                        ? "border-stone-700 bg-stone-700 text-white shadow-sm"
                        : "border-[#E8DFD1] bg-[#FAF6F0] text-[#6E6259] hover:border-stone-300 hover:bg-stone-100 hover:text-[#1F1A17]"
                    }`}
                  >
                    <X className="h-3.5 w-3.5 shrink-0" />
                    <span>Nope</span>
                  </button>

                  <button
                    type="button"
                    disabled={isVoting}
                    onClick={() => onVote("yes")}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      myVote === "yes"
                        ? "border-[#15803D] bg-[#15803D] text-white shadow-sm"
                        : "border-[#E8DFD1] bg-[#FAF6F0] text-[#1F1A17] hover:border-emerald-300 hover:bg-emerald-50 hover:text-[#15803D]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>Yes</span>
                  </button>

                  <button
                    type="button"
                    disabled={isVoting}
                    onClick={() => onVote("love")}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-bold transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      myVote === "love"
                        ? "border-[#E04F26] bg-[#E04F26] text-white shadow-sm"
                        : "border-[#FAD7C8] bg-[#FFF2EC] text-[#E04F26] hover:bg-[#FFE6DA]"
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 shrink-0 ${
                        myVote === "love"
                          ? "fill-white text-white"
                          : "text-[#E04F26]"
                      }`}
                    />
                    <span>Love</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return createPortal(sheetContent, document.body);
}

export default VenueDetailSheet;
