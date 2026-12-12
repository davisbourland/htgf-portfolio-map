"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { isBrowseMapQuery, readMapViewState, writeMapViewState } from "@/lib/map-view-state";
import {
  COMPANY_STATUSES,
  selectedRegions,
  type CompanyStatus,
  type MapRegion,
  type PortfolioQuery,
} from "@/lib/portfolio";

const fieldClassName =
  "h-9 w-full rounded-full border border-brand-200 bg-white px-3 text-sm text-ink outline-none focus:border-berry focus:ring-2 focus:ring-berry/40 dark:border-white/20 dark:bg-ink dark:text-fond";

const searchClassName =
  "h-9 w-full rounded-full border border-berry bg-white px-3 text-sm text-ink outline-none placeholder:text-ink/45 focus:ring-2 focus:ring-berry/45 dark:bg-ink dark:text-fond dark:placeholder:text-fond/45";

const SECTOR_KEEP_OPEN_KEY = "htgf-portfolio.keep-sector-filter-open";
const YEAR_KEEP_OPEN_KEY = "htgf-portfolio.keep-year-filter-open";

export type FilterLabels = {
  searchPlaceholder: string;
  searchButton: string;
  resetButton: string;
  status: string;
  sector: string;
  allSectors: string;
  sectorsSelected: string;
  clearSectors: string;
  sectorMatchAny: string;
  sectorMatchAll: string;
  sectorMatchLabel: string;
  stage: string;
  allStages: string;
  bundesland: string;
  allStates: string;
  yearBasisFounded: string;
  yearBasisInvested: string;
  yearsSelected: string;
  anyYear: string;
  statusLabels: Record<CompanyStatus, string>;
  stageLabels: Record<string, string>;
  stateLabels: Record<string, string>;
  regionLabel: string;
  regionGermany: string;
  regionEurope: string;
  regionUs: string;
};

const REGIONS = ["germany", "europe", "us"] as const;

function buildMapHref(locale: string, state: PortfolioQuery) {
  const params = new URLSearchParams();
  if (state.q?.trim()) params.set("q", state.q.trim());
  for (const status of state.status ?? []) params.append("status", status);
  for (const sector of state.sectors ?? []) params.append("sector", sector);
  if ((state.sectors?.length ?? 0) > 1 && state.sectorMatch === "all") {
    params.set("sectorMatch", "all");
  }
  if (state.stage) params.set("stage", state.stage);
  if (state.bundesland) params.set("bundesland", state.bundesland);
  for (const year of state.foundedYears ?? []) params.append("founded", String(year));
  for (const year of state.investedYears ?? []) params.append("invested", String(year));
  const regions = state.regions;
  if (regions?.includes("us")) params.append("area", "us");
  else if (regions && !(regions.length === 1 && regions[0] === "germany")) {
    if (regions.includes("germany")) params.append("area", "de");
    if (regions.includes("europe")) params.append("area", "eu");
  }
  const query = params.toString();
  return `/${locale}/map${query ? `?${query}` : ""}`;
}

export function PortfolioFilters({
  locale,
  sectors,
  stages,
  states,
  foundedYears,
  investedYears,
  current,
  labels,
  variant = "bar",
}: {
  locale: string;
  sectors: string[];
  stages: string[];
  states: string[];
  foundedYears: number[];
  investedYears: number[];
  current: PortfolioQuery;
  labels: FilterLabels;
  variant?: "bar" | "sheet";
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const selectedStatuses =
    current.status && current.status.length > 0 ? current.status : [...COMPANY_STATUSES];

  function applyFilters(next: PortfolioQuery) {
    startTransition(() => {
      router.push(buildMapHref(locale, next));
    });
  }

  function toggleStatus(status: CompanyStatus) {
    const on = selectedStatuses.includes(status);
    const next = on
      ? selectedStatuses.filter((item) => item !== status)
      : [...selectedStatuses, status];
    if (next.length === 0) return;
    applyFilters({
      ...current,
      status: next.length === COMPANY_STATUSES.length ? undefined : next,
    });
  }

  function toggleRegion(mode: MapRegion) {
    const active = selectedRegions(current);
    if (mode === "us") {
      if (active.length === 1 && active[0] === "us") return;
      applyFilters({ ...current, regions: ["us"], bundesland: undefined });
      return;
    }
    let next: MapRegion[];
    if (active.includes("us")) next = [mode];
    else if (active.includes(mode)) {
      next = active.filter((region) => region !== mode);
      if (next.length === 0) return;
    } else next = [...active, mode];
    const germanyOnly = next.length === 1 && next[0] === "germany";
    applyFilters({
      ...current,
      regions: germanyOnly ? undefined : next,
      bundesland: germanyOnly ? current.bundesland : undefined,
    });
  }

  function onSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    applyFilters({ ...current, q: String(formData.get("q") ?? "") });
  }

  const regions = selectedRegions(current);
  const germanyOnly = regions.length === 1 && regions[0] === "germany";
  const regionShort: Record<(typeof REGIONS)[number], string> = {
    germany: "DE",
    europe: "EU",
    us: "US",
  };
  const regionTitle: Record<(typeof REGIONS)[number], string> = {
    germany: labels.regionGermany,
    europe: labels.regionEurope,
    us: labels.regionUs,
  };
  const row = variant === "bar";

  return (
    <div
      className={row ? "flex flex-nowrap items-center gap-1.5 overflow-x-auto" : "flex flex-col gap-3"}
      data-pending={isPending ? "true" : undefined}
    >
      <form onSubmit={onSearchSubmit} className={row ? "flex w-72 shrink-0 gap-1.5" : "flex min-w-0 gap-2"}>
        <label className="min-w-0 flex-1">
          <span className="sr-only">{labels.searchPlaceholder}</span>
          <input
            type="search"
            name="q"
            defaultValue={current.q ?? ""}
            placeholder={labels.searchPlaceholder}
            className={searchClassName}
          />
        </label>
        <button
          type="submit"
          className="h-9 shrink-0 rounded-full bg-berry px-3 text-sm font-medium text-white"
        >
          {labels.searchButton}
        </button>
      </form>

      <div
        className="inline-flex shrink-0 items-center rounded-full border border-berry/60 bg-white p-0.5 dark:bg-ink"
        role="group"
        aria-label={labels.regionLabel}
      >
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
                  ? "rounded-full bg-berry px-3 py-1.5 text-sm font-medium text-white"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-ink dark:text-fond"
              }
            >
              {regionShort[mode]}
            </button>
          );
        })}
      </div>
      <div
        className="inline-flex shrink-0 items-center rounded-full border border-ink/20 bg-white p-0.5 dark:border-white/25 dark:bg-ink"
        role="group"
        aria-label={labels.status}
      >
        {COMPANY_STATUSES.map((status) => {
          const on = selectedStatuses.includes(status);
          return (
            <button
              key={status}
              type="button"
              aria-pressed={on}
              onClick={() => toggleStatus(status)}
              className={
                on
                  ? "rounded-full bg-ink px-3 py-1.5 text-sm font-medium text-white dark:bg-fond dark:text-ink"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-ink dark:text-fond"
              }
            >
              {labels.statusLabels[status]}
            </button>
          );
        })}
      </div>

      <SectorMultiSelect
        sectors={sectors}
        selected={current.sectors ?? []}
        labels={labels}
        match={current.sectorMatch ?? "any"}
        onMatch={(sectorMatch) => applyFilters({ ...current, sectorMatch })}
        onChange={(next) => applyFilters({ ...current, sectors: next.length ? next : undefined })}
        className={row ? "w-40 shrink-0" : undefined}
      />
      <SelectField
        label={labels.stage}
        value={current.stage ?? ""}
        placeholder={labels.allStages}
        onChange={(stage) => applyFilters({ ...current, stage: stage || undefined })}
        options={stages.map((stage) => ({
          value: stage,
          label: labels.stageLabels[stage] ?? stage,
        }))}
        className={row ? "w-36 shrink-0" : undefined}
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
          className={row ? "w-44 shrink-0" : undefined}
        />
      ) : null}
      <YearMultiSelect
        years={foundedYears}
        selected={current.foundedYears ?? []}
        label={labels.yearBasisFounded}
        clearLabel={labels.anyYear}
        manyLabel={labels.yearsSelected}
        storageKey="founded"
        onChange={(foundedYears) =>
          applyFilters({ ...current, foundedYears: foundedYears.length ? foundedYears : undefined })
        }
        className={row ? "w-44 shrink-0" : undefined}
      />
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
        className={row ? "w-52 shrink-0" : undefined}
      />
      <Link
        href={buildMapHref(locale, { regions: current.regions })}
        onClick={() => {
          const saved = readMapViewState();
          if (saved && isBrowseMapQuery(saved.geoQuery)) {
            writeMapViewState({ ...saved, geoQuery: "" });
          }
        }}
        className="inline-flex h-9 shrink-0 items-center rounded-full border border-brand-200 px-3 text-sm font-medium text-ink hover:bg-white dark:border-white/20 dark:text-fond"
      >
        {labels.resetButton}
      </Link>
    </div>
  );
}

function useFixedMenu(
  open: boolean,
  anchorRef: React.RefObject<HTMLElement | null>,
  minWidth: number,
) {
  const [style, setStyle] = useState<React.CSSProperties>({});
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
    <label className={className ?? "w-full"}>
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClassName}
      >
        {allowEmpty ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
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
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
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
      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-multiselectable="true"
          aria-label={labels.sector}
          style={menuStyle}
          className="max-h-64 overflow-auto rounded-2xl border border-brand-200 bg-white py-1 shadow-lg dark:border-white/15 dark:bg-ink"
        >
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
        </div>
      ) : null}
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
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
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
        <span aria-hidden className="text-berry">
          ▾
        </span>
      </button>
      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-multiselectable="true"
          aria-label={label}
          style={menuStyle}
          className="max-h-64 overflow-auto rounded-2xl border border-berry/40 bg-white py-1 shadow-lg dark:border-white/15 dark:bg-ink"
        >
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
        </div>
      ) : null}
    </div>
  );
}
