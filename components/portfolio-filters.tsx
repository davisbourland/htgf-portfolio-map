"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { isBrowseMapQuery, readMapViewState, writeMapViewState } from "@/lib/map-view-state";
import {
  COMPANY_STATUSES,
  type CompanyStatus,
  type PortfolioQuery,
  type YearBasis,
} from "@/lib/portfolio";

const fieldClassName =
  "h-9 w-full rounded-full border border-brand-200 bg-white px-3 text-sm text-ink outline-none focus:ring-2 focus:ring-berry dark:border-white/20 dark:bg-ink dark:text-fond";

const SECTOR_KEEP_OPEN_KEY = "htgf-portfolio.keep-sector-filter-open";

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
  yearFrom: string;
  yearTo: string;
  yearBasisFounded: string;
  yearBasisInvested: string;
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
  if (state.yearBasis === "invested") params.set("yearBasis", "invested");
  if (state.yearFrom) params.set("yearFrom", String(state.yearFrom));
  if (state.yearTo) params.set("yearTo", String(state.yearTo));
  if (state.region === "europe" || state.region === "us") params.set("region", state.region);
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
    const allOn = selectedStatuses.length === COMPANY_STATUSES.length;
    let next: CompanyStatus[];
    if (allOn) next = [status];
    else if (selectedStatuses.includes(status)) {
      next = selectedStatuses.filter((item) => item !== status);
    } else next = [...selectedStatuses, status];
    applyFilters({
      ...current,
      status: next.length === 0 || next.length === COMPANY_STATUSES.length ? undefined : next,
    });
  }

  function onSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    applyFilters({ ...current, q: String(formData.get("q") ?? "") });
  }

  const region = current.region === "europe" || current.region === "us" ? current.region : "germany";
  const yearBasis: YearBasis = current.yearBasis === "invested" ? "invested" : "founded";
  const yearOptions = (yearBasis === "invested" ? investedYears : foundedYears).map((year) => ({
    value: String(year),
    label: String(year),
  }));
  const regionLabels: Record<(typeof REGIONS)[number], string> =
    variant === "sheet"
      ? { germany: "DE", europe: "EU", us: "US" }
      : {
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
      <div
        className="inline-flex shrink-0 items-center rounded-full border border-brand-200 bg-white p-0.5 dark:border-white/20 dark:bg-ink"
        role="group"
        aria-label={labels.regionLabel}
      >
        {REGIONS.map((mode) => {
          const active = region === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() =>
                applyFilters({
                  ...current,
                  region: mode === "germany" ? undefined : mode,
                  bundesland: mode === "germany" ? current.bundesland : undefined,
                })
              }
              className={
                active
                  ? "rounded-full bg-ink px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-ink"
                  : "rounded-full px-3 py-1.5 text-sm font-medium text-ink dark:text-fond"
              }
            >
              {regionLabels[mode]}
            </button>
          );
        })}
      </div>
      <div className={row ? "flex shrink-0 items-center gap-1.5" : "flex flex-wrap items-center gap-2"} role="group" aria-label={labels.status}>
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
                  ? "rounded-full bg-ink px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-ink"
                  : "rounded-full border border-brand-200 bg-white px-3 py-1.5 text-sm font-medium text-ink dark:border-white/20 dark:bg-ink dark:text-fond"
              }
            >
              {labels.statusLabels[status]}
            </button>
          );
        })}
      </div>

      <form onSubmit={onSearchSubmit} className={row ? "flex w-48 shrink-0 gap-1.5" : "flex min-w-0 gap-2"}>
        <label className="min-w-0 flex-1">
          <span className="sr-only">{labels.searchPlaceholder}</span>
          <input
            type="search"
            name="q"
            defaultValue={current.q ?? ""}
            placeholder={labels.searchPlaceholder}
            className={fieldClassName}
          />
        </label>
        <button
          type="submit"
          className="h-9 shrink-0 rounded-full bg-ink px-3 text-sm font-medium text-white dark:bg-white dark:text-ink"
        >
          {labels.searchButton}
        </button>
      </form>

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
      {region === "germany" ? (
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
      <SelectField
        label={yearBasis === "invested" ? labels.yearBasisInvested : labels.yearBasisFounded}
        value={yearBasis}
        placeholder={labels.yearBasisFounded}
        allowEmpty={false}
        onChange={(value) =>
          applyFilters({
            ...current,
            yearBasis: value === "invested" ? "invested" : undefined,
            yearFrom: undefined,
            yearTo: undefined,
          })
        }
        options={[
          { value: "founded", label: labels.yearBasisFounded },
          { value: "invested", label: labels.yearBasisInvested },
        ]}
        className={row ? "w-44 shrink-0" : undefined}
      />
      <SelectField
        label={labels.yearFrom}
        value={current.yearFrom ? String(current.yearFrom) : ""}
        placeholder={labels.yearFrom}
        onChange={(value) =>
          applyFilters({ ...current, yearFrom: value ? Number(value) : undefined })
        }
        options={yearOptions}
        className={row ? "w-32 shrink-0" : undefined}
      />
      <SelectField
        label={labels.yearTo}
        value={current.yearTo ? String(current.yearTo) : ""}
        placeholder={labels.yearTo}
        onChange={(value) =>
          applyFilters({ ...current, yearTo: value ? Number(value) : undefined })
        }
        options={yearOptions}
        className={row ? "w-32 shrink-0" : undefined}
      />
      <Link
        href={buildMapHref(locale, { region: current.region })}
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
          className="absolute z-40 mt-1 max-h-64 w-full overflow-auto rounded-2xl border border-brand-200 bg-white py-1 shadow-lg dark:border-white/15 dark:bg-ink"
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
