"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Box,
  CalendarPlus,
  Car,
  Check,
  Copy,
  Eye,
  Footprints,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Utensils,
  Wallet,
} from "lucide-react";
import type { PollOption } from "@/types/makanlah";
import {
  buildGoogleMapsPlaceUrl,
  buildStreetViewUrl,
  buildWalkingDirectionsUrl,
} from "@/lib/sg-zones";
import { sanitizeMapsUri } from "@/lib/url-safety";
import { KopiMascot } from "./KopiMascot";

export interface ConsensusBannerProps {
  winner: PollOption;
  allOptions: PollOption[];
  onOpen3DMap: (option: PollOption, allOptions: PollOption[]) => void;
  memberCount?: number;
  explanation?: string;
}

const MIN_PAX = 2;
const MAX_PAX = 8;
const DEFAULT_PAX = 3;

function clampPax(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_PAX;
  return Math.min(MAX_PAX, Math.max(MIN_PAX, Math.round(value)));
}

function resolveEstimatedPerPaxSgd(winner: PollOption): number {
  const ext = winner as PollOption & {
    avg_price_sgd?: number;
    price_tier?: string;
  };
  if (
    typeof ext.avg_price_sgd === "number" &&
    Number.isFinite(ext.avg_price_sgd) &&
    ext.avg_price_sgd > 0
  ) {
    return Math.round(ext.avg_price_sgd);
  }

  const priceText = ext.price_tier || winner.price_signal || "";
  const matches = priceText.match(/\d+(?:\.\d+)?/g);
  if (matches && matches.length > 0) {
    const nums = matches.map(Number).filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length >= 2) {
      return Math.round((nums[0] + nums[1]) / 2);
    }
    if (nums.length === 1) {
      return Math.round(nums[0]);
    }
  }

  // Fallback for $-tier labels like "$", "$$", "$$$"
  const dollarCount = (priceText.match(/\$/g) || []).length;
  if (dollarCount === 1) return 10;
  if (dollarCount === 2) return 20;
  if (dollarCount >= 3) return 35;

  return 18;
}

function formatSgdAmount(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function buildGrabAddress(winner: PollOption): string {
  const address = (winner.address || "").trim();
  const postal = (winner.postal_code || "").trim();

  if (!address) {
    return postal
      ? `${winner.name}, Singapore ${postal}`
      : `${winner.name}, Singapore`;
  }

  const hasPostalInAddress = postal.length > 0 && address.includes(postal);
  const hasSingaporeInAddress = /\bsingapore\b/i.test(address);

  if (hasPostalInAddress) {
    return hasSingaporeInAddress
      ? `${winner.name}, ${address}`
      : `${winner.name}, ${address}, Singapore`;
  }

  if (postal) {
    return hasSingaporeInAddress
      ? `${winner.name}, ${address} ${postal}`
      : `${winner.name}, ${address}, Singapore ${postal}`;
  }

  return hasSingaporeInAddress
    ? `${winner.name}, ${address}`
    : `${winner.name}, ${address}, Singapore`;
}

function getTonightSgtDateStamp(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Singapore",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) {
      return `${year}${month}${day}`;
    }
  } catch {
    // Fallback to deterministic UTC+8 calculation below
  }
  const sgt = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const year = sgt.getUTCFullYear();
  const month = String(sgt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(sgt.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function buildGoogleCalendarUrl(params: {
  winnerName: string;
  location: string;
  description: string;
  mapsUrl: string;
}): string {
  const dateStamp = getTonightSgtDateStamp();
  const dates = `${dateStamp}T190000/${dateStamp}T210000`;
  const title = `MakanLah! Dinner @ ${params.winnerName}`.slice(0, 140);
  const location = params.location.trim().slice(0, 200);
  const summary = params.description.replace(/\s+/g, " ").trim().slice(0, 280);
  const details = summary
    ? `${summary}\n\nGoogle Maps: ${params.mapsUrl}`
    : `Group dinner locked via MakanLah!\n\nGoogle Maps: ${params.mapsUrl}`;

  return (
    "https://calendar.google.com/calendar/render?action=TEMPLATE" +
    `&text=${encodeURIComponent(title)}` +
    `&dates=${encodeURIComponent(dates)}` +
    `&ctz=${encodeURIComponent("Asia/Singapore")}` +
    `&location=${encodeURIComponent(location)}` +
    `&details=${encodeURIComponent(details)}`
  );
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy selection copy fallback
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    el.style.pointerEvents = "none";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function ConsensusBanner({
  winner,
  allOptions,
  onOpen3DMap,
  memberCount,
  explanation,
}: ConsensusBannerProps) {
  const [pax, setPax] = useState<number>(() => clampPax(memberCount));
  const [customBill, setCustomBill] = useState<string>("");
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [copiedGrab, setCopiedGrab] = useState(false);
  const [copiedSplit, setCopiedSplit] = useState(false);
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const clearFeedbackTimers = () => {
    Object.values(timersRef.current).forEach((timerId) => clearTimeout(timerId));
    timersRef.current = {};
  };

  useEffect(() => {
    return () => {
      clearFeedbackTimers();
    };
  }, []);

  useEffect(() => {
    clearFeedbackTimers();
    setCopiedWhatsApp(false);
    setCopiedGrab(false);
    setCopiedSplit(false);
    setCustomBill("");
    setPax(clampPax(memberCount));
  }, [winner.id, memberCount]);

  useEffect(() => {
    let cancelled = false;
    const fireConfetti = async () => {
      try {
        const confettiModule = await import("canvas-confetti");
        const confetti = confettiModule.default;
        if (cancelled || !confetti) return;

        const colors = ["#E04F26", "#15803D", "#F59E0B", "#FB923C", "#FDE68A"];

        confetti({
          particleCount: 65,
          spread: 70,
          origin: { y: 0.62 },
          colors,
          disableForReducedMotion: true,
        });

        window.setTimeout(() => {
          if (cancelled) return;
          confetti({
            particleCount: 30,
            angle: 60,
            spread: 52,
            origin: { x: 0.15, y: 0.68 },
            colors,
            disableForReducedMotion: true,
          });
          confetti({
            particleCount: 30,
            angle: 120,
            spread: 52,
            origin: { x: 0.85, y: 0.68 },
            colors,
            disableForReducedMotion: true,
          });
        }, 220);
      } catch {
        // Ignore confetti errors gracefully
      }
    };

    fireConfetti();
    return () => {
      cancelled = true;
    };
  }, [winner.id]);

  const fallbackMapsQuery = `${winner.name} ${winner.address || "Singapore"}`;
  const mapsUrl = sanitizeMapsUri(
    winner.maps_url ||
      buildGoogleMapsPlaceUrl(winner.name, winner.address, winner.lat, winner.lng),
    fallbackMapsQuery
  );
  const walkUrl = sanitizeMapsUri(
    buildWalkingDirectionsUrl(
      winner.name,
      winner.lat,
      winner.lng,
      winner.nearest_mrt
    ),
    fallbackMapsQuery
  );
  const streetViewUrl = sanitizeMapsUri(
    buildStreetViewUrl(winner.lat, winner.lng),
    fallbackMapsQuery
  );

  const grabAddress = buildGrabAddress(winner);
  const defaultPerPaxSgd = resolveEstimatedPerPaxSgd(winner);
  const parsedCustomBill = Number(customBill);
  const hasValidCustomBill =
    customBill.trim().length > 0 &&
    Number.isFinite(parsedCustomBill) &&
    parsedCustomBill > 0 &&
    parsedCustomBill <= 9999;

  const totalBillSgd = hasValidCustomBill
    ? parsedCustomBill
    : defaultPerPaxSgd * pax;
  const perPaxSgd = totalBillSgd / pax;
  const totalPrefix = hasValidCustomBill ? "" : "~";

  const trimmedExplanation = explanation?.trim() || "";
  const calendarUrl = buildGoogleCalendarUrl({
    winnerName: winner.name,
    location: grabAddress,
    description: trimmedExplanation || winner.why_it_works || "",
    mapsUrl,
  });

  const winnerExt = winner as PollOption & {
    is_fully_vegetarian?: boolean;
    has_vegetarian_options?: boolean;
  };
  const isFullyVeg = Boolean(winnerExt.is_fully_vegetarian);
  const hasVegOptions = Boolean(winnerExt.has_vegetarian_options);

  const scheduleFeedbackReset = (
    key: "whatsapp" | "grab" | "split",
    resetFn: () => void
  ) => {
    if (timersRef.current[key]) {
      clearTimeout(timersRef.current[key]);
    }
    timersRef.current[key] = setTimeout(() => {
      resetFn();
      delete timersRef.current[key];
    }, 2400);
  };

  const handleCopyWhatsApp = async () => {
    const badgeNote =
      winner.badge_type === "muis_verified"
        ? "Halal (MUIS Certified)"
        : winner.badge_type === "mixed_hawker"
          ? "Mixed Hawker (Halal MUIS stalls available)"
          : "Verified";

    const vegNote = isFullyVeg
      ? " · 100% Vegetarian"
      : hasVegOptions
        ? " · Vegetarian-Friendly"
        : "";

    const mrtLine = winner.nearest_mrt
      ? ` (${winner.walking_mins ?? 5} min walk from ${winner.nearest_mrt})`
      : "";

    const inviteText = [
      `🎉 MakanLah! Spot Locked`,
      `🍽️ ${winner.name}`,
      `✅ ${badgeNote}${vegNote} · ${winner.price_signal}`,
      `📍 ${winner.address}${mrtLine}`,
      `💰 Est. ${totalPrefix}S$${formatSgdAmount(perPaxSgd)}/pax (${pax} pax)`,
      `🗺️ ${mapsUrl}`,
      ``,
      `See you there! 🇸🇬`,
    ].join("\n");

    const ok = await copyTextToClipboard(inviteText);
    if (ok) {
      setCopiedWhatsApp(true);
      scheduleFeedbackReset("whatsapp", () => setCopiedWhatsApp(false));
    }
  };

  const handleCopyGrab = async () => {
    const ok = await copyTextToClipboard(grabAddress);
    if (ok) {
      setCopiedGrab(true);
      scheduleFeedbackReset("grab", () => setCopiedGrab(false));
    }
  };

  const handleCopyPayNowSplit = async () => {
    const splitText = [
      `💸 MakanLah! PayNow Split — ${winner.name}`,
      `👥 ${pax} pax · Total: ${totalPrefix}S$${formatSgdAmount(totalBillSgd)}`,
      `💰 ${totalPrefix}S$${formatSgdAmount(perPaxSgd)} / pax`,
      `📍 ${grabAddress}`,
    ].join("\n");

    const ok = await copyTextToClipboard(splitText);
    if (ok) {
      setCopiedSplit(true);
      scheduleFeedbackReset("split", () => setCopiedSplit(false));
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 340, damping: 26 }}
      className="overflow-hidden rounded-[20px] border border-[#FAD7C8] bg-white shadow-[0_2px_12px_rgba(31,26,23,0.06)]"
    >
      {/* Top Celebration Header */}
      <div className="flex items-center gap-3 border-b border-[#F3E6D8] bg-gradient-to-r from-[#FFF2EC] via-[#FAF6F0] to-emerald-50/70 px-4 py-3">
        <div className="shrink-0">
          <KopiMascot mood="celebrating" size={44} />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-extrabold tracking-tight text-[#1F1A17]">
            Spot Locked! 🎉
          </h3>
          <p className="text-xs text-[#6E6259]">
            Everyone&apos;s in — time to makan.
          </p>
        </div>
      </div>

      {/* Winner Details */}
      <div className="space-y-3 p-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {winner.badge_type === "muis_verified" ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-600" />
                <span>Halal · MUIS Certified</span>
              </span>
            ) : winner.badge_type === "mixed_hawker" ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                <Utensils className="h-3 w-3 shrink-0 text-amber-700" />
                <span>Mixed Hawker</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#EDE4D8] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E6259]">
                <MapPin className="h-3 w-3 shrink-0" />
                <span>Verified</span>
              </span>
            )}

            {isFullyVeg ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                <span>🌱 100% Veg</span>
              </span>
            ) : hasVegOptions ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                <span>🥗 Veg Options</span>
              </span>
            ) : null}
          </div>

          <h4 className="text-base font-bold leading-snug text-[#1F1A17]">
            {winner.name}
          </h4>

          {/* Address + 1-Click Copy for Grab / Zig */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 text-xs leading-relaxed text-[#6E6259]">
              <span className="font-semibold text-[#1F1A17]">
                {winner.price_signal}
              </span>{" "}
              · {winner.address}
              {winner.postal_code && !winner.address.includes(winner.postal_code)
                ? ` (${winner.postal_code})`
                : ""}
            </p>

            <button
              type="button"
              onClick={handleCopyGrab}
              aria-label="Copy venue name and address for Grab or Zig"
              className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition active:scale-[0.98] cursor-pointer ${
                copiedGrab
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-[#EDE4D8] bg-[#FAF6F0] text-[#1F1A17] hover:bg-[#F2EAE0]"
              }`}
            >
              {copiedGrab ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <Car className="h-3.5 w-3.5 shrink-0 text-[#E04F26]" />
              )}
              <span>{copiedGrab ? "Copied!" : "Copy for Grab / Zig"}</span>
            </button>
          </div>

          {trimmedExplanation && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-[#FFF8EB] px-3 py-2 text-xs leading-relaxed text-[#463D36]">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>{trimmedExplanation}</span>
            </div>
          )}

          {winner.why_it_works && winner.why_it_works !== trimmedExplanation && (
            <p className="rounded-xl border border-[#EFE7DA] bg-[#FAF6F0] px-3 py-2 text-xs leading-relaxed text-[#463D36]">
              {winner.why_it_works}
            </p>
          )}
        </div>

        {/* PayNow Per-Pax Split Estimator */}
        <div className="rounded-2xl border border-[#EFE7DA] bg-[#FAF6F0] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1F1A17]">
                <Wallet className="h-3.5 w-3.5 shrink-0 text-[#E04F26]" />
                <span>PayNow Split</span>
              </span>

              <div
                className="inline-flex items-center rounded-full border border-[#E6DACB] bg-white p-0.5"
                role="group"
                aria-label="Group size for PayNow split estimator"
              >
                <button
                  type="button"
                  onClick={() => setPax((prev) => Math.max(MIN_PAX, prev - 1))}
                  disabled={pax <= MIN_PAX}
                  aria-label="Decrease group size"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#1F1A17] transition hover:bg-[#FAF6F0] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[3.2rem] text-center text-xs font-bold tabular-nums text-[#1F1A17]">
                  {pax} pax
                </span>
                <button
                  type="button"
                  onClick={() => setPax((prev) => Math.min(MAX_PAX, prev + 1))}
                  disabled={pax >= MAX_PAX}
                  aria-label="Increase group size"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#1F1A17] transition hover:bg-[#FAF6F0] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="text-right">
              <span className="text-sm font-extrabold tabular-nums text-[#E04F26]">
                {totalPrefix}S${formatSgdAmount(perPaxSgd)}/pax
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 items-center gap-1.5">
              <label
                htmlFor={`paynow-bill-${winner.id}`}
                className="shrink-0 text-[11px] font-semibold text-[#6E6259]"
              >
                Bill (S$)
              </label>
              <div className="relative flex-1 max-w-[130px]">
                <input
                  id={`paynow-bill-${winner.id}`}
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={9999}
                  step="0.50"
                  value={customBill}
                  onChange={(e) => setCustomBill(e.target.value)}
                  placeholder={String(defaultPerPaxSgd * pax)}
                  aria-label="Custom total bill in SGD"
                  className="h-9 w-full rounded-xl border border-[#E6DACB] bg-white px-2.5 text-xs font-semibold tabular-nums text-[#1F1A17] placeholder:text-[#A3968B] focus:border-[#E04F26] focus:outline-none"
                />
              </div>
              {customBill.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setCustomBill("")}
                  aria-label="Reset to estimated bill"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E6DACB] bg-white text-[#6E6259] transition hover:bg-[#F2EAE0] hover:text-[#1F1A17] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleCopyPayNowSplit}
              className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition active:scale-[0.98] cursor-pointer ${
                copiedSplit
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-[#E6DACB] bg-white text-[#1F1A17] hover:bg-[#F2EAE0]"
              }`}
            >
              {copiedSplit ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0 text-[#6E6259]" />
              )}
              <span>{copiedSplit ? "Copied!" : "Copy PayNow Split"}</span>
            </button>
          </div>

          <p className="text-[11px] tabular-nums text-[#6E6259]">
            {hasValidCustomBill ? "Custom total:" : "Est. group total:"}{" "}
            <span className="font-semibold text-[#1F1A17]">
              {totalPrefix}S${formatSgdAmount(totalBillSgd)}
            </span>{" "}
            split across {pax} pax
          </p>
        </div>

        {/* Primary Action Row: Open 3D Map + Directions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onOpen3DMap(winner, allOptions)}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#E04F26] px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#C63D19] active:scale-[0.98] cursor-pointer"
          >
            <Box className="h-3.5 w-3.5 shrink-0" />
            <span>Open 3D Map</span>
          </button>

          <a
            href={walkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98]"
          >
            <Footprints className="h-3.5 w-3.5 shrink-0" />
            <span>Directions</span>
          </a>
        </div>

        {/* Secondary Action Row: Street View + Google Calendar + Share WhatsApp */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <a
            href={streetViewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#EDE4D8] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#1F1A17] transition hover:bg-[#F2EAE0]"
          >
            <Eye className="h-3.5 w-3.5 shrink-0 text-[#6E6259]" />
            <span>Street View</span>
          </a>

          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#EDE4D8] bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#1F1A17] transition hover:bg-[#F2EAE0]"
          >
            <CalendarPlus className="h-3.5 w-3.5 shrink-0 text-[#E04F26]" />
            <span>Calendar 7–9 PM</span>
          </a>

          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className={`col-span-2 flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition active:scale-[0.98] cursor-pointer sm:col-span-1 ${
              copiedWhatsApp
                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                : "border-[#EDE4D8] bg-[#FAF6F0] text-[#1F1A17] hover:bg-[#F2EAE0]"
            }`}
          >
            {copiedWhatsApp ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5 shrink-0 text-[#6E6259]" />
            )}
            <span>{copiedWhatsApp ? "Copied!" : "Share WhatsApp"}</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export default ConsensusBanner;
