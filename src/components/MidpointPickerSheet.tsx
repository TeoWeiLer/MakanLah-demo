"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Compass,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  TrainFront,
  X,
} from "lucide-react";
import {
  MRT_LINE_META,
  MRT_STATIONS,
  computeMrtMidpoint,
  resolveMrtStation,
  type MrtLineCode,
  type MrtStation,
} from "@/lib/mrt-midpoint";

export interface MidpointSelectionResult {
  stationName: string;
  areaLabel: string;
  lat: number;
  lng: number;
  summary: string;
  sourceStations: string[];
}

export interface MidpointPickerSheetProps {
  open: boolean;
  onClose: () => void;
  detectedStations?: string[];
  onApplyMidpoint: (result: MidpointSelectionResult) => void;
}

const MIN_STATIONS = 2;
const MAX_STATIONS = 6;

const LINE_FILTERS: ReadonlyArray<"ALL" | MrtLineCode> = [
  "ALL",
  "NSL",
  "EWL",
  "NEL",
  "CCL",
  "DTL",
  "TEL",
];

const QUICK_PRESETS: ReadonlyArray<{
  label: string;
  stationIds: readonly string[];
}> = [
  { label: "Jurong East + Tampines", stationIds: ["jurong-east", "tampines"] },
  { label: "Woodlands + Punggol + CBD", stationIds: ["woodlands", "punggol", "raffles-place"] },
  { label: "Clementi + Bedok", stationIds: ["clementi", "bedok"] },
];

const STATION_BY_ID = new Map<string, MrtStation>(
  MRT_STATIONS.map((station) => [station.id, station])
);

function resolveUniqueStationIds(inputs?: string[]): string[] {
  if (!Array.isArray(inputs) || inputs.length === 0) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const raw of inputs) {
    const station = resolveMrtStation(raw);
    if (station && !seen.has(station.id)) {
      seen.add(station.id);
      ids.push(station.id);
      if (ids.length >= MAX_STATIONS) break;
    }
  }
  return ids;
}

export function MidpointPickerSheet({
  open,
  onClose,
  detectedStations,
  onApplyMidpoint,
}: MidpointPickerSheetProps) {
  const detectedIds = useMemo(
    () => resolveUniqueStationIds(detectedStations),
    [detectedStations]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeLine, setActiveLine] = useState<"ALL" | MrtLineCode>("ALL");

  // Sync detected stations whenever the sheet opens
  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      setActiveLine("ALL");
      return;
    }

    if (detectedIds.length > 0) {
      setSelectedIds(detectedIds);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, detectedIds, onClose]);

  const selectedStations = useMemo(
    () =>
      selectedIds
        .map((id) => STATION_BY_ID.get(id))
        .filter((s): s is MrtStation => Boolean(s)),
    [selectedIds]
  );

  const midpoint = useMemo(() => {
    if (selectedStations.length < MIN_STATIONS) return null;
    return computeMrtMidpoint(selectedStations.map((s) => s.name));
  }, [selectedStations]);

  const filteredStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MRT_STATIONS.filter((station) => {
      if (activeLine !== "ALL" && !station.lines.includes(activeLine)) {
        return false;
      }
      if (!q) return true;
      if (station.name.toLowerCase().includes(q)) return true;
      if (station.lines.some((line) => line.toLowerCase().includes(q))) return true;
      return station.aliases.some((alias) => alias.toLowerCase().includes(q));
    });
  }, [searchQuery, activeLine]);

  const toggleStation = (stationId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(stationId)) {
        return prev.filter((id) => id !== stationId);
      }
      if (prev.length >= MAX_STATIONS) {
        return prev;
      }
      return [...prev, stationId];
    });
  };

  const applyPreset = (stationIds: readonly string[]) => {
    setSelectedIds([...stationIds].slice(0, MAX_STATIONS));
  };

  const handleConfirm = () => {
    if (!midpoint || selectedStations.length < MIN_STATIONS) return;
    onApplyMidpoint({
      stationName: midpoint.midpointStation,
      areaLabel: midpoint.area,
      lat: midpoint.lat,
      lng: midpoint.lng,
      summary: midpoint.summary,
      sourceStations: midpoint.matchedOrigins,
    });
    onClose();
  };

  const detectedNames = useMemo(
    () =>
      detectedIds
        .map((id) => STATION_BY_ID.get(id)?.name)
        .filter((name): name is string => Boolean(name)),
    [detectedIds]
  );

  const canApply = Boolean(midpoint && selectedStations.length >= MIN_STATIONS);
  const maxBarDistance = midpoint
    ? Math.max(1, ...midpoint.originDistances.map((d) => d.distanceKm))
    : 1;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center p-0 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Meet in the Middle MRT Calculator"
        >
          {/* Warm Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1F1A17]/45 backdrop-blur-[2px]"
          />

          {/* Foodie.Id Crisp White Bottom Sheet (Mobile) / Centered Dialog (Desktop) */}
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 400, damping: 34 }}
            className="relative z-10 flex max-h-[90dvh] w-full max-w-[440px] md:max-w-lg flex-col overflow-hidden rounded-t-3xl md:rounded-3xl border border-[#E8DFD1] bg-white shadow-[0_20px_60px_rgba(31,26,23,0.22)]"
          >
            {/* Mobile grabber bar */}
            <div className="flex justify-center pt-2.5 md:hidden">
              <div className="h-1 w-10 rounded-full bg-[#E8DFD1]" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-[#F2EAE0] px-5 pt-3.5 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FAD7C8]/70 bg-[#FFF2EC] text-[#E04F26]">
                  <TrainFront className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[16px] font-extrabold tracking-tight text-[#1F1A17]">
                    Meet in the Middle
                  </h2>
                  <p className="truncate text-[11.5px] text-[#6E6259]">
                    Pick 2–6 friends&apos; SG MRT stations for a fair interchange
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    aria-label="Clear selected stations"
                    className="inline-flex items-center gap-1 rounded-full border border-[#E8DFD1] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#6E6259] transition-colors hover:border-[#FAD7C8] hover:bg-[#FFF2EC] hover:text-[#E04F26]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Clear</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close midpoint calculator"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E8DFD1] bg-[#FAF6F0] text-[#6E6259] transition-colors hover:bg-[#F2EAE0] hover:text-[#1F1A17]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#FAF6F0] px-4 py-4">
              {/* Auto-detected from chat banner */}
              {detectedNames.length > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2 text-[11.5px] font-medium text-[#15803D]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      Spotted in chat: <strong className="font-bold">{detectedNames.join(", ")}</strong>
                    </span>
                  </div>
                  {selectedIds.join(",") !== detectedIds.join(",") && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds(detectedIds)}
                      className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10.5px] font-bold text-[#15803D] transition hover:bg-white"
                    >
                      Use chat
                    </button>
                  )}
                </div>
              )}

              {/* Selected Friends' MRTs Tray */}
              <div className="rounded-[20px] border border-[#E8DFD1] bg-white p-3.5 shadow-[0_2px_12px_rgba(31,26,23,0.06)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6E6259]">
                    Friends&apos; Starting MRTs
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                      selectedStations.length >= MIN_STATIONS
                        ? "border border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                        : "border border-[#E8DFD1] bg-[#FAF6F0] text-[#6E6259]"
                    }`}
                  >
                    {selectedStations.length} / {MAX_STATIONS}
                  </span>
                </div>

                {selectedStations.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {selectedStations.map((station) => (
                      <span
                        key={station.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#FAD7C8] bg-[#FFF2EC] py-1 pl-2.5 pr-1.5 text-[12px] font-bold text-[#B33714]"
                      >
                        <span className="flex items-center gap-0.5" aria-hidden="true">
                          {station.lines.map((line) => (
                            <span
                              key={line}
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: MRT_LINE_META[line].color }}
                            />
                          ))}
                        </span>
                        <span>{station.name}</span>
                        <button
                          type="button"
                          onClick={() => toggleStation(station.id)}
                          aria-label={`Remove ${station.name}`}
                          className="inline-flex h-4 w-4 items-center justify-center rounded-full text-[#B33714]/75 transition hover:bg-[#FAD7C8]/60 hover:text-[#B33714]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    <p className="text-[12px] text-[#6E6259]">
                      Tap 2–6 MRT stations below or try a popular SG split:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => applyPreset(preset.stationIds)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E8DFD1] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-semibold text-[#1F1A17] transition hover:border-[#FAD7C8] hover:bg-[#FFF2EC] hover:text-[#E04F26] active:scale-95"
                        >
                          <Compass className="h-3 w-3 text-[#E04F26]" />
                          <span>{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedStations.length === 1 && (
                  <p className="mt-2 text-[11.5px] font-medium text-[#9A8E83]">
                    Pick at least 1 more MRT station to calculate the fairest interchange.
                  </p>
                )}
              </div>

              {/* Live Fair Midpoint Preview Card */}
              <AnimatePresence mode="wait">
                {midpoint && (
                  <motion.div
                    key={midpoint.stationId + "-" + selectedIds.join(",")}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="rounded-[20px] border border-[#FAD7C8] bg-white p-4 shadow-[0_6px_20px_rgba(224,79,38,0.09)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#15803D]">
                        <MapPin className="h-3 w-3" />
                        Fairest Midpoint
                      </span>
                      {midpoint.directLineCount === midpoint.originDistances.length ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-bold text-[#15803D]">
                          <Check className="h-3 w-3" />
                          Direct line for all
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#6E6259] tabular-nums">
                          ~{midpoint.averageDistanceKm.toFixed(1)} km avg
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[19px] font-extrabold tracking-tight text-[#1F1A17]">
                        {midpoint.midpointStation}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1">
                        {midpoint.lines.map((line) => (
                          <span
                            key={line}
                            className="rounded-md px-2 py-0.5 font-mono text-[10.5px] font-bold text-white shadow-xs"
                            style={{ backgroundColor: MRT_LINE_META[line].color }}
                            title={MRT_LINE_META[line].name}
                          >
                            {line}
                          </span>
                        ))}
                      </div>
                    </div>

                    <p className="mt-2 rounded-xl border border-[#F2EAE0] bg-[#FAF6F0] px-3 py-2 text-[12px] leading-relaxed text-[#4A403A]">
                      {midpoint.summary}
                    </p>

                    {/* Per-Friend Distances */}
                    <div className="mt-3 space-y-2">
                      <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-[#9A8E83]">
                        <span>Per-Friend Travel</span>
                        <span>Est. Distance &amp; MRT</span>
                      </div>

                      {midpoint.originDistances.map((item) => {
                        const pct =
                          item.distanceKm === 0
                            ? 8
                            : Math.max(12, Math.round((item.distanceKm / maxBarDistance) * 100));

                        return (
                          <div
                            key={item.stationId}
                            className="rounded-xl border border-[#F2EAE0] bg-[#FAF6F0]/70 px-3 py-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-[12px]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="truncate font-bold text-[#1F1A17]">
                                  {item.stationName}
                                </span>
                                {item.directLine ? (
                                  <span className="shrink-0 rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                                    {item.distanceKm === 0
                                      ? "Here"
                                      : item.sharedLines[0]
                                        ? `Direct ${item.sharedLines[0]}`
                                        : "Direct"}
                                  </span>
                                ) : (
                                  <span className="shrink-0 rounded-full border border-[#E8DFD1] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6259]">
                                    Transfer
                                  </span>
                                )}
                              </div>
                              <span className="shrink-0 font-mono text-[11.5px] font-semibold text-[#6E6259] tabular-nums">
                                {item.distanceKm === 0
                                  ? "0 km"
                                  : `${item.distanceKm.toFixed(1)} km · ~${item.estimatedTransitMins}m`}
                              </span>
                            </div>

                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE7DA]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: item.directLine ? "#15803D" : "#E04F26",
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Search & Quick-Add Station Picker */}
              <div className="rounded-[20px] border border-[#E8DFD1] bg-white p-3.5 shadow-[0_2px_12px_rgba(31,26,23,0.06)]">
                {/* Search Input */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9A8E83]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search MRT, mall, or area (e.g. NEX, CBD, PLQ)..."
                    aria-label="Search Singapore MRT stations"
                    className="w-full rounded-xl border border-[#E8DFD1] bg-[#FAF6F0] py-2 pl-9 pr-8 text-[13px] font-medium text-[#1F1A17] placeholder:text-[#9A8E83] focus:border-[#E04F26] focus:bg-white focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#9A8E83] hover:bg-[#F2EAE0] hover:text-[#1F1A17]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Line Filter Pills */}
                <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {LINE_FILTERS.map((line) => {
                    const isActive = activeLine === line;
                    const meta = line === "ALL" ? null : MRT_LINE_META[line];
                    return (
                      <button
                        key={line}
                        type="button"
                        onClick={() => setActiveLine(line)}
                        aria-pressed={isActive}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition active:scale-95 ${
                          isActive
                            ? "border-[#1F1A17] bg-[#1F1A17] text-white"
                            : "border-[#E8DFD1] bg-[#FAF6F0] text-[#6E6259] hover:bg-[#F2EAE0] hover:text-[#1F1A17]"
                        }`}
                      >
                        {meta && (
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: meta.color }}
                          />
                        )}
                        <span>{line === "ALL" ? "All 25" : line}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Station Chips Grid */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {filteredStations.length > 0 ? (
                    filteredStations.map((station) => {
                      const isSelected = selectedIds.includes(station.id);
                      const isMaxed = !isSelected && selectedIds.length >= MAX_STATIONS;

                      return (
                        <button
                          key={station.id}
                          type="button"
                          onClick={() => toggleStation(station.id)}
                          disabled={isMaxed}
                          aria-pressed={isSelected}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-all active:scale-95 ${
                            isSelected
                              ? "border-[#E04F26] bg-[#FFF2EC] text-[#E04F26] shadow-2xs"
                              : "border-[#E8DFD1] bg-[#FAF6F0] text-[#1F1A17] hover:border-[#FAD7C8] hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                          }`}
                        >
                          <span className="flex items-center gap-0.5" aria-hidden="true">
                            {station.lines.map((line) => (
                              <span
                                key={line}
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: MRT_LINE_META[line].color }}
                              />
                            ))}
                          </span>
                          <span>{station.name}</span>
                          {isSelected && <Check className="h-3 w-3 shrink-0" strokeWidth={2.5} />}
                        </button>
                      );
                    })
                  ) : (
                    <p className="w-full py-3 text-center text-[12px] text-[#9A8E83]">
                      No MRT station matched &ldquo;{searchQuery}&rdquo;. Try a nearby hub like Bugis, Bishan, or Paya Lebar.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Sticky Apply Footer */}
            <div className="border-t border-[#E8DFD1] bg-white px-5 py-3">
              <button
                type="button"
                onClick={handleConfirm}
                disabled={!canApply}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E04F26] py-3 text-[14px] font-bold text-white shadow-sm transition-colors hover:bg-[#C63D19] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {canApply && midpoint ? (
                  <>
                    <span>Meet at {midpoint.stationName}</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={2.3} />
                  </>
                ) : (
                  <span>
                    Pick {MIN_STATIONS - selectedStations.length} more{" "}
                    {MIN_STATIONS - selectedStations.length === 1 ? "station" : "stations"} to
                    calculate
                  </span>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
