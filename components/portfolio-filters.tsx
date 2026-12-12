"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { isBrowseMapQuery, readMapViewState, writeMapViewState } from "@/lib/map-view-state";
import { COMPANY_STATUSES, type CompanyStatus, type PortfolioQuery } from "@/lib/portfolio";

const fieldClassName =
  "w-full rounded-full border border-brand-200 bg-white px-4 py-2.5 text-sm text-ink outline-none focus:ring-2 focus:ring-berry dark:border-white/20 dark:bg-ink dark:text-fond";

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
  foundedFrom: string;
  foundedTo: string;
  anyYear: string;
  statusLabels: Record<CompanyStatus, string>;
  stageLabels: Record<string, string>;
  stateLabels: Record<string, string>;
  regionLabel: string;
  regionGermany: string;
  regionWorld: string;
};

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
  if (state.foundedFrom) params.set("foundedFrom", String(state.foundedFrom));
  if (state.foundedTo) params.set("foundedTo", String(state.foundedTo));
  if (state.region === "world") params.set("region", "world");
  const query = params.toString();
  return `/${locale}/map${query ? `?${query}` : ""}`;
}

export function PortfolioFilters({
  locale,
  sectors,
  stages,
  states,
  years,
  current,
  labels,
}: {
  locale: string;
  sectors: string[];
  stages: string[];
  states: string[];
  years: number[];
  current: PortfolioQuery;
  labels: FilterLabels;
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

  const world = current.region === "world";

  return (
    <div className="flex flex-col gap-3" data-pending={isPending ? "true" : undefined}>
      <div
        className="hidden w-fit items-center rounded-full border border-brand-200 bg-white p-0.5 lg:inline-flex dark:border-white/20 dark:bg-ink"
        role="group"
        aria-label={labels.regionLabel}
      >
        {(
          [
            ["germany", labels.regionGermany],
            ["world", labels.regionWorld],
          ] as const
        ).map(([mode, label]) => {
          const active = world ? mode === "world" : mode === "germany";
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() =>
                applyFilters({ ...current, region: mode === "world" ? "world" : undefined })
              }
              className={
                active
                  ? "rounded-full bg-ink px-4 py-2 font-heading text-sm text-white"
                  : "rounded-full px-4 py-2 font-heading text-sm text-ink dark:text-fond"
              }
            >
              {label}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={labels.status}>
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
                  ? "rounded-full bg-ink px-4 py-2 font-heading text-sm text-white"
                  : "rounded-full border border-brand-200 bg-white px-4 py-2 font-heading text-sm text-ink dark:border-white/20 dark:bg-ink dark:text-fond"
              }
            >
              {labels.statusLabels[status]}
            </button>
          );
        })}
      </div>

      <form onSubmit={onSearchSubmit} className="flex min-w-0 flex-1 gap-2">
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
          className="shrink-0 rounded-full bg-ink px-5 py-2.5 font-heading text-sm text-white"
        >
          {labels.searchButton}
        </button>
      </form>

      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <SectorMultiSelect
          sectors={sectors}
          selected={current.sectors ?? []}
          labels={labels}
          onChange={(next) =>
            applyFilters({ ...current, sectors: next.length ? next : undefined })
          }
        />
        <div
          className="inline-flex items-center rounded-full border border-brand-200 bg-white p-0.5 dark:border-white/20 dark:bg-ink"
          role="group"
          aria-label={labels.sectorMatchLabel}
        >
          {(["any", "all"] as const).map((mode) => {
            const active = (current.sectorMatch ?? "any") === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                onClick={() => applyFilters({ ...current, sectorMatch: mode })}
                className={
                  active
                    ? "rounded-full bg-ink px-3 py-1.5 font-heading text-sm text-white"
                    : "rounded-full px-3 py-1.5 font-heading text-sm text-ink dark:text-fond"
                }
              >
                {mode === "any" ? labels.sectorMatchAny : labels.sectorMatchAll}
              </button>
            );
          })}
        </div>

        <SelectField
          label={labels.stage}
          value={current.stage ?? ""}
          placeholder={labels.allStages}
          onChange={(stage) => applyFilters({ ...current, stage: stage || undefined })}
          options={stages.map((stage) => ({
            value: stage,
            label: labels.stageLabels[stage] ?? stage,
          }))}
          className="lg:w-44"
        />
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
          className="lg:w-56"
        />
        <SelectField
          label={labels.foundedFrom}
          value={current.foundedFrom ? String(current.foundedFrom) : ""}
          placeholder={labels.anyYear}
          onChange={(value) =>
            applyFilters({
              ...current,
              foundedFrom: value ? Number(value) : undefined,
            })
          }
          options={years.map((year) => ({ value: String(year), label: String(year) }))}
          className="lg:w-40"
        />
        <SelectField
          label={labels.foundedTo}
          value={current.foundedTo ? String(current.foundedTo) : ""}
          placeholder={labels.anyYear}
          onChange={(value) =>
            applyFilters({ ...current, foundedTo: value ? Number(value) : undefined })
          }
          options={years.map((year) => ({ value: String(year), label: String(year) }))}
          className="lg:w-40"
        />
        <Link
          href={`/${locale}/map`}
          onClick={() => {
            const saved = readMapViewState();
            if (saved && isBrowseMapQuery(saved.geoQuery)) {
              writeMapViewState({ ...saved, geoQuery: "" });
            }
          }}
          className="inline-flex shrink-0 items-center rounded-full border border-brand-200 px-5 py-2.5 font-heading text-sm text-ink hover:bg-white dark:border-white/20 dark:text-fond"
        >
          {labels.resetButton}
        </Link>
      </div>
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
}: {
  label: string;
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <label className={`w-full ${className ?? ""}`}>
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClassName}
      >
        <option value="">{placeholder}</option>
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
  onChange,
}: {
  sectors: string[];
  selected: string[];
  labels: FilterLabels;
  onChange: (next: string[]) => void;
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
    <div ref={rootRef} className="relative w-full lg:w-64">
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
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={() => onChange([])}
              className="w-full rounded-full px-3 py-1.5 text-left font-heading text-sm text-ink disabled:text-ink/40 dark:text-fond"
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
