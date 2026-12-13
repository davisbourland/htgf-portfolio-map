"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isBrowseMapQuery, readMapViewState, writeMapViewState } from "@/lib/map-view-state";
import {
  COMPANY_STATUSES,
  selectedRegions,
  type CompanyStatus,
  type MapRegion,
  type PortfolioQuery,
} from "@/lib/portfolio";

const fieldClassName =
  "h-8 w-full rounded-full border border-ink/10 bg-white px-2.5 text-[13px] font-normal! text-ink shadow-sm outline-none transition-colors focus:border-berry focus:ring-2 focus:ring-berry/25 dark:border-white/15 dark:bg-ink dark:text-fond dark:shadow-none";

const SECTOR_KEEP_OPEN_KEY = "htgf-portfolio.keep-sector-filter-open";
const STATUS_KEEP_OPEN_KEY = "htgf-portfolio.keep-status-filter-open";
const YEAR_KEEP_OPEN_KEY = "htgf-portfolio.keep-year-filter-open";
const ROUND_KEEP_OPEN_KEY = "htgf-portfolio.keep-round-filter-open";

export type FilterLabels = {
  searchPlaceholder: string;
  searchButton: string;
  resetButton: string;
  status: string;
  statusAll: string;
  sector: string;
  allSectors: string;
  sectorsSelected: string;
  clearSectors: string;
  sectorMatchAny: string;
  sectorMatchAll: string;
  sectorMatchLabel: string;
  stage: string;
  allStages: string;
  roundsSelected: string;
  bundesland: string;
  allStates: string;
  yearBasisInvested: string;
  yearsSelected: string;
  anyYear: string;
  statusLabels: Record<CompanyStatus, string>;
  stateLabels: Record<string, string>;
  regionLabel: string;
  regionGermany: string;
  regionEurope: string;
  regionUs: string;
};

const REGIONS = ["germany", "europe", "us"] as const;

const REGION_SHORT: Record<(typeof REGIONS)[number], string> = {
  germany: "DE",
  europe: "EU",
  us: "US",
};

/** DE / EU / US toggle. Lives on the map chrome, not in the filter bar. */
export function RegionPill({
  current,
  labels,
  onQueryChange,
  className,
}: {
  current: PortfolioQuery;
  labels: Pick<FilterLabels, "regionLabel" | "regionGermany" | "regionEurope" | "regionUs">;
  onQueryChange: (next: PortfolioQuery) => void;
  className?: string;
}) {
  const regions = selectedRegions(current);
  const regionTitle: Record<(typeof REGIONS)[number], string> = {
    germany: labels.regionGermany,
    europe: labels.regionEurope,
    us: labels.regionUs,
  };

  function toggleRegion(mode: MapRegion) {
    const active = selectedRegions(current);
    if (mode === "us") {
      if (active.length === 1 && active[0] === "us") return;
      onQueryChange({ ...current, regions: ["us"], bundesland: undefined });
      return;
    }
    let next: MapRegion[];
    if (active.includes("us")) next = [mode];
    else if (active.includes(mode)) {
      next = active.filter((region) => region !== mode);
      if (next.length === 0) return;
    } else next = [...active, mode];
    const germanyOnly = next.length === 1 && next[0] === "germany";
    onQueryChange({
      ...current,
      regions: germanyOnly ? undefined : next,
      bundesland: germanyOnly ? current.bundesland : undefined,
    });
  }

  return (
    <div
      role="group"
      aria-label={labels.regionLabel}
      className={
        className ??
        "inline-flex h-10 shrink-0 items-center gap-2.5 rounded-full border border-brand-200 bg-white/95 px-3 shadow-md dark:border-white/15 dark:bg-ink/95"
      }
    >
      <span className="shrink-0 text-[13px] text-ink/55 dark:text-fond/55">
        {labels.regionLabel}
      </span>
      {REGIONS.map((mode) => {
        const active = regions.includes(mode);
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            title={regionTitle[mode]}
            onClick={() => toggleRegion(mode)}
            className={
              active
                ? "border-b-2 border-berry pb-0.5 text-[13px] font-medium text-ink dark:text-fond"
                : "border-b-2 border-transparent pb-0.5 text-[13px] text-ink/40 hover:text-ink/70 dark:text-fond/40 dark:hover:text-fond/70"
            }
          >
            {REGION_SHORT[mode]}
          </button>
        );
      })}
    </div>
  );
}

export function PortfolioFilters({
  sectors,
  rounds,
  states,
  investedYears,
  current,
  labels,
  onQueryChange,
  variant = "bar",
}: {
  locale: string;
  sectors: string[];
  rounds: string[];
  states: string[];
  investedYears: number[];
  current: PortfolioQuery;
  labels: FilterLabels;
  onQueryChange: (next: PortfolioQuery) => void;
  variant?: "bar" | "sheet";
}) {
  const selectedStatuses = current.status ?? [];

  function applyFilters(next: PortfolioQuery) {
    onQueryChange(next);
  }

  const regions = selectedRegions(current);
  const germanyOnly = regions.length === 1 && regions[0] === "germany";
  const row = variant === "bar";

  return (
    <div
      className={row ? "flex flex-nowrap items-center gap-1.5 overflow-x-auto" : "flex flex-col gap-3"}
    >
      <StatusMultiSelect
        selected={selectedStatuses}
        labels={labels}
        onChange={(next) =>
          applyFilters({
            ...current,
            status: next.length === 0 ? undefined : next,
          })
        }
        className={row ? "w-32 shrink-0" : undefined}
      />

      <SectorMultiSelect
        sectors={sectors}
        selected={current.sectors ?? []}
        labels={labels}
        match={current.sectorMatch ?? "any"}
        onMatch={(sectorMatch) => applyFilters({ ...current, sectorMatch })}
        onChange={(next) => applyFilters({ ...current, sectors: next.length ? next : undefined })}
        className={row ? "w-36 shrink-0" : undefined}
      />
      <RoundMultiSelect
        rounds={rounds}
        selected={current.lastRounds ?? []}
        labels={labels}
        onChange={(next) =>
          applyFilters({
            ...current,
            lastRounds: next.length === 0 ? undefined : next,
          })
        }
        className={row ? "w-48 shrink-0" : undefined}
      />
      {germanyOnly ? (
        <SelectField
          label={labels.bundesland}
          value={current.bundesland ?? ""}
          placeholder={labels.allStates}
          onChange={(bundesland) =>
            applyFilters({ ...current, bundesland: bundesland || undefined })
          }
          options={states.map((code) => ({
            value: code,
            label: labels.stateLabels[code] ?? code,
          }))}
          className={row ? "w-36 shrink-0" : undefined}
        />
      ) : null}
      <YearMultiSelect
        years={investedYears}
        selected={current.investedYears ?? []}
        label={labels.yearBasisInvested}
        clearLabel={labels.anyYear}
        manyLabel={labels.yearsSelected}
        storageKey="invested"
        onChange={(investedYears) =>
          applyFilters({ ...current, investedYears: investedYears.length ? investedYears : undefined })
        }
        className={row ? "w-48 shrink-0" : undefined}
      />
      <button
        type="button"
        onClick={() => {
          const saved = readMapViewState();
          if (saved && isBrowseMapQuery(saved.geoQuery)) {
            writeMapViewState({ ...saved, geoQuery: "" });
          }
          applyFilters({ regions: current.regions });
        }}
        className="inline-flex h-8 shrink-0 items-center rounded-full border border-ink/10 bg-white px-2.5 text-[13px] text-ink shadow-sm hover:border-ink/25 dark:border-white/15 dark:bg-ink dark:text-fond dark:shadow-none"
      >
        {labels.resetButton}
      </button>
    </div>
  );
}

function useFixedMenu(
  open: boolean,
  anchorRef: React.RefObject<HTMLElement | null>,
  minWidth: number,
) {
  // Always fixed from the first paint. An unpositioned portal was ending up in
  // normal document flow for one frame, shrinking the map and flashing tiles.
  const [style, setStyle] = useState<React.CSSProperties>({
    position: "fixed",
    left: 0,
    top: 0,
    visibility: "hidden",
    zIndex: 70,
  });
  useEffect(() => {
    if (!open) return;
    function place() {
      const node = anchorRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const width = Math.max(rect.width, minWidth);
      const menuHeight = 256;
      const openUp = rect.bottom + menuHeight > window.innerHeight && rect.top > menuHeight;
      setStyle({
        position: "fixed",
        left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
        width,
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        transform: openUp ? "translateY(-100%)" : undefined,
        visibility: "visible",
        zIndex: 70,
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchorRef, minWidth]);
  return style;
}

function SelectField({
  label,
  value,
  placeholder,
  options,
  onChange,
  className,
  allowEmpty = true,
}: {
  label: string;
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  className?: string;
  allowEmpty?: boolean;
}) {
  return (
    <label className={`relative ${className ?? "w-full"}`}>
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClassName} appearance-none pr-7`}
      >
        {allowEmpty ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-ink/40 dark:text-fond/45">
        ▾
      </span>
    </label>
  );
}

function SectorMultiSelect({
  sectors,
  selected,
  labels,
  match,
  onMatch,
  onChange,
  className,
}: {
  sectors: string[];
  selected: string[];
  labels: FilterLabels;
  match: "any" | "all";
  onMatch: (mode: "any" | "all") => void;
  onChange: (next: string[]) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SECTOR_KEEP_OPEN_KEY) === "1") {
        sessionStorage.removeItem(SECTOR_KEEP_OPEN_KEY);
        // Reopen after the filter navigation remounts this control.
        // The flag is written in the click handler, so this cannot run during SSR.
        queueMicrotask(() => setOpen(true));
      }
    } catch {
      // Ignore storage failures.
    }
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const menuStyle = useFixedMenu(open, rootRef, 240);

  const summary =
    selected.length === 0
      ? labels.allSectors
      : selected.length === 1
        ? selected[0]
        : labels.sectorsSelected.replace("{count}", String(selected.length));

  return (
    <div ref={rootRef} className={`relative ${className ?? "w-full"}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={labels.sector}
        onClick={() => setOpen((value) => !value)}
        className={`${fieldClassName} flex items-center justify-between gap-2 text-left`}
      >
        <span className="truncate">{summary}</span>
        <span aria-hidden className="text-ink/40">
          ▾
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              role="listbox"
              aria-multiselectable="true"
              aria-label={labels.sector}
              style={menuStyle}
              className="max-h-64 overflow-auto rounded-2xl border border-brand-200 bg-white py-1 shadow-lg dark:border-white/15 dark:bg-ink"
            >,
          <div className="border-b border-brand-200 px-2 py-1.5 dark:border-white/10">
            <div className="mb-1 flex rounded-full bg-fond p-0.5 dark:bg-white/10" role="group" aria-label={labels.sectorMatchLabel}>
              {(["any", "all"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={match === mode}
                  onClick={() => {
                    try {
                      sessionStorage.setItem(SECTOR_KEEP_OPEN_KEY, "1");
                    } catch {
                      // Ignore storage failures.
                    }
                    onMatch(mode);
                  }}
                  className={
                    match === mode
                      ? "flex-1 rounded-full bg-ink px-2 py-1 text-sm font-medium text-white"
                      : "flex-1 rounded-full px-2 py-1 text-sm font-medium text-ink dark:text-fond"
                  }
                >
                  {mode === "any" ? labels.sectorMatchAny : labels.sectorMatchAll}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={() => onChange([])}
              className="w-full rounded-full px-3 py-1.5 text-left text-sm font-medium text-ink disabled:text-ink/40 dark:text-fond"
            >
              {labels.clearSectors}
            </button>
          </div>
          {sectors.map((sector) => {
            const checked = selected.includes(sector);
            return (
              <label
                key={sector}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-ink hover:bg-fond dark:text-fond dark:hover:bg-white/5"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    try {
                      sessionStorage.setItem(SECTOR_KEEP_OPEN_KEY, "1");
                    } catch {
                      // Ignore storage failures.
                    }
                    onChange(
                      checked
                        ? selected.filter((item) => item !== sector)
                        : [...selected, sector],
                    );
                  }}
                  className="size-4 rounded border-brand-200 text-ink"
                />
                <span>{sector}</span>
              </label>
            );
          })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function RoundMultiSelect({
  rounds,
  selected,
  labels,
  onChange,
  className,
}: {
  rounds: string[];
  selected: string[];
  labels: FilterLabels;
  onChange: (next: string[]) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const menuStyle = useFixedMenu(open, rootRef, 280);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(ROUND_KEEP_OPEN_KEY) === "1") {
        sessionStorage.removeItem(ROUND_KEEP_OPEN_KEY);
        queueMicrotask(() => setOpen(true));
      }
    } catch {
      // Ignore storage failures.
    }
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const summary =
    selected.length === 0
      ? labels.allStages
      : selected.length === 1
        ? selected[0]
        : labels.roundsSelected.replace("{count}", String(selected.length));

  return (
    <div ref={rootRef} className={`relative ${className ?? "w-full"}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={labels.stage}
        onClick={() => setOpen((value) => !value)}
        className={`${fieldClassName} flex items-center justify-between gap-2 text-left ${
          selected.length ? "border-ink" : ""
        }`}
      >
        <span className="truncate">{summary}</span>
        <span aria-hidden className="text-ink/50 dark:text-fond/50">
          ▾
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              role="listbox"
              aria-multiselectable="true"
              aria-label={labels.stage}
              style={menuStyle}
              className="max-h-64 overflow-auto rounded-2xl border border-brand-200 bg-white py-1 shadow-lg dark:border-white/15 dark:bg-ink"
            >
              {rounds.map((round) => {
                const checked = selected.includes(round);
                return (
                  <label
                    key={round}
                    className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-ink hover:bg-fond dark:text-fond dark:hover:bg-white/5"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked
                          ? selected.filter((item) => item !== round)
                          : [...selected, round];
                        try {
                          sessionStorage.setItem(ROUND_KEEP_OPEN_KEY, "1");
                        } catch {
                          // Ignore storage failures.
                        }
                        onChange(next);
                      }}
                      className="size-4 accent-ink"
                    />
                    <span>{round}</span>
                  </label>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function StatusMultiSelect({
  selected,
  labels,
  onChange,
  className,
}: {
  selected: CompanyStatus[];
  labels: FilterLabels;
  onChange: (next: CompanyStatus[]) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const menuStyle = useFixedMenu(open, rootRef, 180);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(STATUS_KEEP_OPEN_KEY) === "1") {
        sessionStorage.removeItem(STATUS_KEEP_OPEN_KEY);
        queueMicrotask(() => setOpen(true));
      }
    } catch {
      // Ignore storage failures.
    }
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const summary =
    selected.length === 0
      ? labels.status
      : selected.length === 1
        ? labels.statusLabels[selected[0]]
        : selected.map((status) => labels.statusLabels[status]).join(", ");

  return (
    <div ref={rootRef} className={`relative ${className ?? "w-full"}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={labels.status}
        onClick={() => setOpen((value) => !value)}
        className={`${fieldClassName} flex items-center justify-between gap-2 text-left ${
          selected.length ? "border-ink" : ""
        }`}
      >
        <span className="truncate">{summary}</span>
        <span aria-hidden className="text-ink/50 dark:text-fond/50">
          ▾
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              role="listbox"
              aria-multiselectable="true"
              aria-label={labels.status}
              style={menuStyle}
              className="max-h-64 overflow-auto rounded-2xl border border-brand-200 bg-white py-1 shadow-lg dark:border-white/15 dark:bg-ink"
            >,
          {COMPANY_STATUSES.map((status) => {
            const checked = selected.includes(status);
            return (
              <label
                key={status}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm text-ink hover:bg-fond dark:text-fond dark:hover:bg-white/5"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    const next = checked
                      ? selected.filter((item) => item !== status)
                      : [...selected, status];
                    try {
                      sessionStorage.setItem(STATUS_KEEP_OPEN_KEY, "1");
                    } catch {
                      // Ignore storage failures.
                    }
                    onChange(next);
                  }}
                  className="size-4 accent-ink"
                />
                <span
                  className="inline-block size-2.5 rounded-full"
                  style={{ backgroundColor: status === "active" ? "#FF4B2B" : status === "exited" ? "#00A8B5" : "#F0B400" }}
                  aria-hidden
                />
                <span>{labels.statusLabels[status]}</span>
              </label>
            );
          })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function YearMultiSelect({
  years,
  selected,
  label,
  clearLabel,
  manyLabel,
  storageKey,
  onChange,
  className,
}: {
  years: number[];
  selected: number[];
  label: string;
  clearLabel: string;
  manyLabel: string;
  storageKey: string;
  onChange: (next: number[]) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    try {
      if (sessionStorage.getItem(YEAR_KEEP_OPEN_KEY) === storageKey) {
        sessionStorage.removeItem(YEAR_KEEP_OPEN_KEY);
        queueMicrotask(() => setOpen(true));
      }
    } catch {
      // Ignore storage failures.
    }
  }, [selected, storageKey]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const menuStyle = useFixedMenu(open, rootRef, 160);

  const summary =
    selected.length === 0
      ? label
      : selected.length === 1
        ? String(selected[0])
        : manyLabel.replace("{count}", String(selected.length));

  return (
    <div ref={rootRef} className={`relative ${className ?? "w-full"}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
        className={`${fieldClassName} flex items-center justify-between gap-2 text-left ${
          selected.length ? "border-berry" : ""
        }`}
      >
        <span className="truncate">{summary}</span>
        <span aria-hidden className="text-[11px] text-ink/40 dark:text-fond/45">
          ▾
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              role="listbox"
              aria-multiselectable="true"
              aria-label={label}
              style={menuStyle}
              className="max-h-64 overflow-auto rounded-2xl border border-berry/40 bg-white py-1 shadow-lg dark:border-white/15 dark:bg-ink"
            >,
          {selected.length > 0 ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="w-full border-b border-brand-200 px-3 py-1.5 text-left text-sm font-medium text-ink dark:border-white/10 dark:text-fond"
            >
              {clearLabel}
            </button>
          ) : null}
          {years.map((year) => {
            const checked = selected.includes(year);
            return (
              <label
                key={year}
                className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-ink hover:bg-fond dark:text-fond dark:hover:bg-white/5"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    try {
                      sessionStorage.setItem(YEAR_KEEP_OPEN_KEY, storageKey);
                    } catch {
                      // Ignore storage failures.
                    }
                    onChange(
                      checked
                        ? selected.filter((item) => item !== year)
                        : [...selected, year].sort((a, b) => a - b),
                    );
                  }}
                  className="size-4 accent-berry"
                />
                <span>{year}</span>
              </label>
            );
          })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
