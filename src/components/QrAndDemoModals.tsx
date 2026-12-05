"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  Copy,
  Database,
  Globe,
  Loader2,
  Play,
  QrCode,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { Profile } from "@/types/makanlah";

export interface QrJoinModalProps {
  open: boolean;
  onClose: () => void;
  roomName: string;
}

export function QrJoinModal({ open, onClose, roomName }: QrJoinModalProps) {
  const [joinUrl, setJoinUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const { origin, pathname } = window.location;
      setJoinUrl(`${origin}${pathname}?join=1`);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const handleCopy = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = joinUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center p-0 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Scan to Join and Vote"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1F1A17]/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 400, damping: 34 }}
            className="relative z-10 flex max-h-[90dvh] w-full max-w-[440px] md:max-w-lg flex-col overflow-hidden rounded-t-3xl md:rounded-3xl border border-[#E8DFD1] bg-white shadow-[0_20px_60px_rgba(31,26,23,0.22)]"
          >
            {/* Mobile grabber */}
            <div className="flex shrink-0 justify-center pt-2.5 md:hidden">
              <div className="h-1 w-10 rounded-full bg-[#E8DFD1]" />
            </div>

            {/* Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#F2EAE0] px-4 sm:px-5 pt-3.5 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FAD7C8]/70 bg-[#FFF2EC] text-[#E04F26]">
                  <QrCode className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[16px] font-extrabold tracking-tight text-[#1F1A17]">
                    Scan to Join &amp; Vote
                  </h2>
                  <p className="truncate text-[11.5px] text-[#6E6259]">
                    {roomName || "MakanLah!"} · Live group poll
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close QR Join modal"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E8DFD1] bg-[#FAF6F0] text-[#6E6259] transition-colors hover:bg-[#F2EAE0] hover:text-[#1F1A17] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* QR Card */}
            <div className="flex flex-1 flex-col items-center overflow-y-auto bg-[#FAF6F0] px-4 sm:px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center">
              <div className="rounded-[20px] border border-[#E8DFD1] bg-white p-3.5 sm:p-4 shadow-[0_2px_12px_rgba(31,26,23,0.06)]">
                {joinUrl ? (
                  <QRCodeSVG
                    value={joinUrl}
                    size={188}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#1F1A17"
                  />
                ) : (
                  <div className="flex h-[188px] w-[188px] items-center justify-center text-[#9A8E83]">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-center gap-1.5 text-[13.5px] font-bold text-[#1F1A17]">
                <Smartphone className="h-4 w-4 shrink-0 text-[#E04F26]" />
                <span>Scan to Join &amp; Vote</span>
              </div>
              <p className="mt-1 max-w-[280px] text-[12px] leading-relaxed text-[#6E6259]">
                Scan the QR code on your phone to choose your profile and vote live.
              </p>

              {/* URL + Copy Button */}
              <div className="mt-4 flex w-full items-center gap-2 rounded-xl border border-[#E8DFD1] bg-white p-1.5 pl-3 shadow-xs">
                <span className="min-w-0 flex-1 truncate text-left font-mono text-[11px] text-[#6E6259]">
                  {joinUrl || "?join=1"}
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-bold transition-all active:scale-95 cursor-pointer ${
                    copied
                      ? "bg-[#15803D] text-white"
                      : "bg-[#E04F26] text-white hover:bg-[#C63D19]"
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export interface DemoControlsModalProps {
  open: boolean;
  onClose: () => void;
  onResetRoom: () => Promise<void>;
  onTriggerFallback: () => Promise<void>;
  onFireDemoScript?: () => Promise<void>;
  showDemoSwitcher?: boolean;
  onToggleDemoSwitcher?: () => void;
  profiles?: Profile[];
  activeUserId?: string;
  onSelectProfile?: (id: string) => void;
  mode: "supabase" | "demo_local";
  hasGeminiKey: boolean;
  hasGoogleMapsKey: boolean;
  isResetting: boolean;
  isTriggeringFallback: boolean;
}

function getProfileDietaryHint(profile: Profile): {
  label: string;
  className: string;
} | null {
  const parts: string[] = [];
  if (profile.halal_tier && profile.halal_tier.toUpperCase() !== "NONE") {
    parts.push(profile.halal_tier);
  }
  const hc = profile.hard_constraints;
  if (Array.isArray(hc)) {
    hc.forEach((item) => parts.push(String(item)));
  } else if (typeof hc === "string" && hc.trim()) {
    parts.push(hc);
  } else if (hc && typeof hc === "object") {
    Object.entries(hc).forEach(([k, v]) => {
      if (v) parts.push(typeof v === "string" ? v : k);
    });
  }

  const joined = parts.join(" ").toUpperCase();
  if (joined.includes("MUIS") || joined.includes("HALAL")) {
    return {
      label: "MUIS Halal",
      className: "bg-emerald-600 text-white",
    };
  }
  if (joined.includes("VEG")) {
    return {
      label: "Veg",
      className: "bg-lime-600 text-white",
    };
  }
  if (joined.includes("NO_PORK") || joined.includes("PORK_FREE")) {
    return {
      label: "No Pork",
      className: "bg-rose-100 text-rose-800 border border-rose-200",
    };
  }
  if (joined.includes("NO_BEEF") || joined.includes("BEEF_FREE")) {
    return {
      label: "No Beef",
      className: "bg-rose-100 text-rose-800 border border-rose-200",
    };
  }
  return null;
}

export function DemoControlsModal({
  open,
  onClose,
  onResetRoom,
  onTriggerFallback,
  onFireDemoScript,
  showDemoSwitcher = false,
  onToggleDemoSwitcher,
  profiles,
  activeUserId,
  onSelectProfile,
  mode,
  hasGeminiKey,
  hasGoogleMapsKey,
  isResetting,
  isTriggeringFallback,
}: DemoControlsModalProps) {
  const [isFiringScript, setIsFiringScript] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const handleRunDemoScript = async () => {
    if (!onFireDemoScript || isFiringScript) return;
    setIsFiringScript(true);
    try {
      onClose();
      await onFireDemoScript();
    } finally {
      setIsFiringScript(false);
    }
  };

  const handleReset = async () => {
    if (isResetting) return;
    await onResetRoom();
    onClose();
  };

  const handleFallback = async () => {
    if (isTriggeringFallback) return;
    await onTriggerFallback();
    onClose();
  };

  const handlePickPersona = (profileId: string) => {
    if (!onSelectProfile) return;
    onSelectProfile(profileId);
    onClose();
  };

  const activeProfile = profiles?.find((p) => p.id === activeUserId) ?? null;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center p-0 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Demo Controls"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1F1A17]/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 400, damping: 34 }}
            className="relative z-10 flex max-h-[90dvh] w-full max-w-[440px] md:max-w-lg flex-col overflow-hidden rounded-t-3xl md:rounded-3xl border border-[#E8DFD1] bg-white shadow-[0_20px_60px_rgba(31,26,23,0.22)]"
          >
            {/* Mobile grabber */}
            <div className="flex shrink-0 justify-center pt-2.5 md:hidden">
              <div className="h-1 w-10 rounded-full bg-[#E8DFD1]" />
            </div>

            {/* Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#F2EAE0] px-4 sm:px-5 pt-3.5 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FAD7C8]/70 bg-[#FFF2EC] text-[#E04F26]">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[16px] font-extrabold tracking-tight text-[#1F1A17]">
                    Demo Controls
                  </h2>
                  <p className="truncate text-[11.5px] text-[#6E6259]">
                    Persona switcher, live status &amp; quick reset
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Demo Controls"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E8DFD1] bg-[#FAF6F0] text-[#6E6259] transition-colors hover:bg-[#F2EAE0] hover:text-[#1F1A17] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body (fits cleanly on 375px-430px phones) */}
            <div className="flex-1 overflow-y-auto bg-[#FAF6F0] px-4 sm:px-5 py-4 space-y-4">
              {/* Direct 1-Tap Switch Active Demo Persona */}
              {profiles && profiles.length > 0 && onSelectProfile && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[#6E6259]">
                      <Users className="h-3.5 w-3.5 text-[#E04F26]" />
                      <span>Switch Active Demo Persona</span>
                    </div>
                    {activeProfile && (
                      <span className="truncate max-w-[130px] rounded-full border border-[#FAD7C8] bg-[#FFF2EC] px-2 py-0.5 text-[10px] font-bold text-[#B33714]">
                        {activeProfile.avatar_emoji} {activeProfile.name}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {profiles.map((profile) => {
                      const isActive = profile.id === activeUserId;
                      const hint = getProfileDietaryHint(profile);
                      return (
                        <button
                          key={profile.id}
                          type="button"
                          onClick={() => handlePickPersona(profile.id)}
                          className={`flex min-h-[50px] items-center gap-2 rounded-2xl border px-3 py-2 text-left transition-all active:scale-[0.98] cursor-pointer ${
                            isActive
                              ? "border-[#E04F26] bg-[#FFF2EC] ring-1 ring-[#E04F26]/25 shadow-xs"
                              : "border-[#E8DFD1] bg-white hover:border-[#FAD7C8] hover:bg-[#FFFDF9]"
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#EDE4D8] bg-[#FAF6F0] text-base">
                            {profile.avatar_emoji}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`truncate text-[12px] font-bold ${
                                  isActive
                                    ? "text-[#B33714]"
                                    : "text-[#1F1A17]"
                                }`}
                              >
                                {profile.name}
                              </span>
                              {isActive && (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#E04F26]" />
                              )}
                            </div>
                            {hint ? (
                              <span
                                className={`mt-0.5 inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none ${hint.className}`}
                              >
                                {hint.label}
                              </span>
                            ) : (
                              <span className="mt-0.5 block truncate text-[10px] text-[#9A8E83]">
                                Tap to chat as
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Live System Status Badges */}
              <div>
                <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-[#9A8E83]">
                  Live Status
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div
                    className={`min-w-0 rounded-xl border p-2.5 ${
                      mode === "supabase"
                        ? "border-emerald-200 bg-emerald-50"
                        : "border-amber-200 bg-amber-50"
                    }`}
                  >
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-[#6E6259]">
                      <Database className="h-3 w-3 shrink-0 text-emerald-700" />
                      <span className="truncate">Sync</span>
                    </div>
                    <p
                      className={`mt-1 truncate text-[11.5px] font-bold ${
                        mode === "supabase"
                          ? "text-emerald-800"
                          : "text-amber-900"
                      }`}
                    >
                      {mode === "supabase" ? "Supabase" : "Local Demo"}
                    </p>
                  </div>

                  <div
                    className={`min-w-0 rounded-xl border p-2.5 ${
                      hasGeminiKey
                        ? "border-emerald-200 bg-emerald-50"
                        : "border-amber-200 bg-amber-50"
                    }`}
                  >
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-[#6E6259]">
                      <Sparkles className="h-3 w-3 shrink-0 text-[#E04F26]" />
                      <span className="truncate">Gemini</span>
                    </div>
                    <p
                      className={`mt-1 truncate text-[11.5px] font-bold ${
                        hasGeminiKey ? "text-emerald-800" : "text-amber-900"
                      }`}
                    >
                      {hasGeminiKey ? "Live API" : "Fallback"}
                    </p>
                  </div>

                  <div className="min-w-0 rounded-xl border border-[#E8DFD1] bg-white p-2.5">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-[#6E6259]">
                      <Globe className="h-3 w-3 shrink-0 text-[#E04F26]" />
                      <span className="truncate">3D Maps</span>
                    </div>
                    <p className="mt-1 truncate text-[11.5px] font-bold text-[#1F1A17]">
                      {hasGoogleMapsKey ? "Google 3D" : "MapLibre 3D"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                {onToggleDemoSwitcher && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showDemoSwitcher}
                    onClick={onToggleDemoSwitcher}
                    className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors active:scale-[0.99] cursor-pointer ${
                      showDemoSwitcher
                        ? "border-[#FAD7C8] bg-[#FFF2EC]"
                        : "border-[#E8DFD1] bg-white hover:bg-[#FAF6F0]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[13px] font-bold text-[#1F1A17]">
                          Demo Persona Switcher Bar
                        </p>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                            showDemoSwitcher
                              ? "bg-[#E04F26] text-white"
                              : "bg-[#EDE4D8] text-[#6E6259]"
                          }`}
                        >
                          {showDemoSwitcher ? "On" : "Off"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6E6259]">
                        Pin 1-tap friend switcher bar above the chat input
                      </p>
                    </div>
                    <span
                      className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                        showDemoSwitcher ? "bg-[#E04F26]" : "bg-[#DDD2C2]"
                      }`}
                    >
                      <span
                        className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                          showDemoSwitcher ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </span>
                  </button>
                )}

                {onFireDemoScript && (
                  <button
                    type="button"
                    onClick={handleRunDemoScript}
                    disabled={isFiringScript || isResetting}
                    className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl bg-[#E04F26] px-3.5 py-3 text-left text-white shadow-sm transition-colors hover:bg-[#C63D19] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                      {isFiringScript ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4 fill-current" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold">
                        Auto-Play Demo Chat
                      </p>
                      <p className="text-[11px] text-white/85">
                        Sends 4 realistic group messages to fill filters
                      </p>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleFallback}
                  disabled={isTriggeringFallback}
                  className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-left transition-colors hover:bg-amber-100/80 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 border border-amber-200">
                    {isTriggeringFallback ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldAlert className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-amber-950">
                      Drop Cached Demo Poll
                    </p>
                    <p className="text-[11px] text-amber-900/80">
                      Instant Bugis Halal (MUIS) + Lau Pa Sat poll cards
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isResetting}
                  className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border border-[#FAD7C8] bg-[#FFF2EC] px-3.5 py-3 text-left transition-colors hover:bg-[#FFE4D6] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#E04F26] border border-[#FAD7C8]">
                    {isResetting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-[#B33714]">
                      Reset Room
                    </p>
                    <p className="text-[11px] text-[#B33714]/80">
                      Clears messages, polls &amp; meal filters
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="shrink-0 border-t border-[#E8DFD1] bg-white px-4 sm:px-5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-center text-[10.5px] text-[#9A8E83]">
              Tip: Triple-tap the MakanLah! header anytime to open Demo Controls
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
