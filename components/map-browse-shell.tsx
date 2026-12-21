"use client";

import { useEffect, useMemo, useRef, useState, type ComponentProps, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { PortfolioListItem } from "@/components/portfolio-list-item";
import { prefetchMapAssets } from "@/lib/map-assets";
import { readMapViewForQuery, readMapViewState, writeMapViewState } from "@/lib/map-view-state";
import { useIsLgUp } from "@/lib/use-is-lg-up";
import type { CompanyStatus, MapCompany, MapRegion } from "@/lib/portfolio";

type PortfolioMapComponent = typeof import("@/components/portfolio-map").PortfolioMap;

let cachedMap: PortfolioMapComponent | null = null;

function StablePortfolioMap(props: ComponentProps<PortfolioMapComponent>) {
  // A function is a lazy initialiser. The cached component is itself a function,
  // so it has to be returned from an arrow function or React will call it.
  const [MapView, setMapView] = useState<PortfolioMapComponent | null>(() => cachedMap);

  useEffect(() => {
    if (cachedMap) {
      setMapView(() => cachedMap);
      return;
    }
    let active = true;
    void import("@/components/portfolio-map").then((mod) => {
      cachedMap = mod.PortfolioMap;
      if (active) setMapView(() => mod.PortfolioMap);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!MapView) {
    return <div className="h-full w-full bg-[#f4f1ea]" />;
  }
  return <MapView {...props} />;
}

type SheetSnap = "peek" | "mid" | "full";

const SHEET_HEIGHT: Record<SheetSnap, string> = {
  peek: "8.75rem",
  mid: "42dvh",
  full: "78dvh",
};

function initialSelectedId(geoQuery: string, companies: MapCompany[]) {
  const saved = readMapViewForQuery(geoQuery);
  if (!saved?.selectedId) return null;
  return companies.some((company) => company.id === saved.selectedId) ? saved.selectedId : null;
}

function FilterIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 5h16" />
      <path d="M7 12h10" />
      <path d="M10 19h4" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

function CompanySearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="block">
      <span className="sr-only">{placeholder}</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-full border border-berry bg-white px-3 text-sm text-ink outline-none placeholder:text-ink/45 focus:ring-2 focus:ring-berry/45 dark:bg-ink dark:text-fond dark:placeholder:text-fond/45"
      />
    </label>
  );
}

function WholeMapIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 3H5a2 2 0 0 0-2 2v3" />
      <path d="M16 3h3a2 2 0 0 1 2 2v3" />
      <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
      <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}

export function MapBrowseShell({
  companies,
  geoQuery,
  statusLabels,
  labels,
  mobileFilters,
  regionControl,
  activeFilterCount = 0,
  loadingLabel,
  companyCount,
  views,
}: {
  companies: MapCompany[];
  geoQuery: string;
  statusLabels: Record<CompanyStatus, string>;
  labels: {
    results: string;
    noResults: string;
    noMapPoints: string;
    viewProfile: string;
    openInGoogleMaps: string;
    pinCount: string;
    chooseCompany: string;
    filters: string;
    closeFilters: string;
    showAllPins: string;
    searchPlaceholder: string;
  };
  mobileFilters?: ReactNode;
  regionControl?: ReactNode;
  activeFilterCount?: number;
  loadingLabel: string;
  companyCount: number;
  views: MapRegion[];
}) {
  const isLgUp = useIsLgUp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [listQuery, setListQuery] = useState("");
  const visibleCompanies = useMemo(() => {
    const needle = listQuery.trim().toLowerCase();
    return companies.filter((company) => {
      if (!needle) return !company.unplaced;
      const blob = [
        company.name,
        company.shortDescription,
        company.sectors.join(" "),
        company.stageLabel ?? "",
        company.lastRound ?? "",
      ]
        .join("\n")
        .toLowerCase();
      return blob.includes(needle);
    });
  }, [companies, listQuery]);
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("peek");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fitOverviewToken, setFitOverviewToken] = useState(0);
  const itemRefs = useRef(new Map<string, HTMLLIElement>());
  const didRestoreSelectionRef = useRef(false);
  const dragRef = useRef<{ startY: number; startSnap: SheetSnap } | null>(null);

  useEffect(() => {
    prefetchMapAssets();
  }, []);

  useEffect(() => {
    if (!didRestoreSelectionRef.current) {
      didRestoreSelectionRef.current = true;
      setSelectedId(initialSelectedId(geoQuery, companies));
      return;
    }
    const existing = readMapViewState();
    if (!existing) return;
    writeMapViewState({ ...existing, geoQuery, selectedId });
  }, [geoQuery, companies, selectedId]);

  const [filterQuery, setFilterQuery] = useState(geoQuery);
  if (filterQuery !== geoQuery) {
    setFilterQuery(geoQuery);
    setFiltersOpen(false);
  }

  function selectCompany(id: string | null) {
    setSelectedId(id);
    if (isLgUp) return;
    // Full list stays searchable. Selection only drops the extended sheet to the semi height.
    if (id) setSheetSnap("mid");
    else setSheetSnap("peek");
  }

  function showWholeMap() {
    setSelectedId(null);
    if (!isLgUp) {
      setSheetSnap("peek");
      setFiltersOpen(false);
    }
    setFitOverviewToken((token) => token + 1);
  }

  useEffect(() => {
    // Desktop: keep the selected row where it is in the list.
    // Mobile: scroll the selected row to the top of the sheet viewport.
    if (!selectedId || isLgUp) return;
    if (sheetSnap === "peek") return;
    let cancelled = false;
    let frame = 0;

    const alignToTop = () => {
      const item = itemRefs.current.get(selectedId);
      if (!item) return false;
      const container = item.closest("[data-map-list-scroll]") as HTMLElement | null;
      if (!container) return false;
      const style = window.getComputedStyle(container);
      if (style.display === "none" || container.clientHeight < 64) return false;
      const delta = item.getBoundingClientRect().top - container.getBoundingClientRect().top;
      if (Math.abs(delta) > 1) container.scrollTop += delta;
      const remaining = item.getBoundingClientRect().top - container.getBoundingClientRect().top;
      return Math.abs(remaining) <= 1;
    };

    const tick = () => {
      if (cancelled) return;
      const settled = alignToTop();
      frame += 1;
      // The sheet height eases for 200ms. Stop once the row is on the top edge,
      // and always stop so a row near the end of the list cannot loop forever.
      if (!settled && frame < 24) requestAnimationFrame(tick);
    };

    const start = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(start);
    };
  }, [selectedId, visibleCompanies, sheetSnap, isLgUp]);

  useEffect(() => {
    if (!filtersOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [filtersOpen]);

  function onHandlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { startY: event.clientY, startSnap: sheetSnap };
  }

  function onHandlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!dragRef.current) return;
    const delta = dragRef.current.startY - event.clientY;
    if (Math.abs(delta) < 36) return;
    const order: SheetSnap[] = ["peek", "mid", "full"];
    const startIndex = order.indexOf(dragRef.current.startSnap);
    if (delta > 0 && startIndex < order.length - 1) {
      setSheetSnap(order[startIndex + 1]);
      dragRef.current = { startY: event.clientY, startSnap: order[startIndex + 1] };
    } else if (delta < 0 && startIndex > 0) {
      setSheetSnap(order[startIndex - 1]);
      dragRef.current = { startY: event.clientY, startSnap: order[startIndex - 1] };
    }
  }

  function onListQuery(value: string) {
    setListQuery(value);
    if (!isLgUp && value.trim() && sheetSnap === "peek") setSheetSnap("mid");
  }

  const resultsLabel = labels.results.replace("{count}", String(visibleCompanies.length));

  const listBody = (
    <>
      {visibleCompanies.length === 0 ? (
        <p className="p-8 text-center text-sm text-ink/70 dark:text-fond/70">{labels.noResults}</p>
      ) : (
        <ul>
          {visibleCompanies.map((company) => (
            <li
              key={company.id}
              ref={(node) => {
                if (node) itemRefs.current.set(company.id, node);
                else itemRefs.current.delete(company.id);
              }}
            >
              <PortfolioListItem
                company={company}
                selected={selectedId === company.id}
                onSelect={selectCompany}
                onHover={isLgUp ? setHoveredId : undefined}
                viewProfileLabel={labels.viewProfile}
                mapsLabel={labels.openInGoogleMaps}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col lg:flex-row">
      <section className="relative min-h-0 w-full flex-1 basis-0 self-stretch" aria-label="Map">
        <StablePortfolioMap
          geoQuery={geoQuery}
          companies={companies}
          statusLabels={statusLabels}
          viewProfileLabel={labels.viewProfile}
          mapsLabel={labels.openInGoogleMaps}
          selectedId={selectedId}
          hoveredId={isLgUp ? hoveredId : null}
          onSelect={selectCompany}
          emptyMessage={labels.noMapPoints}
          companyCount={companyCount}
          pinCountLabel={(count: number) => labels.pinCount.replace("{count}", String(count))}
          chooseLabel={labels.chooseCompany}
          loadingLabel={loadingLabel}
          fitOverviewToken={fitOverviewToken}
          views={views}
        />
        <div className="absolute left-3 top-3 z-20 flex items-center gap-2">
          {!isLgUp && mobileFilters ? (
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/95 px-3.5 py-2.5 font-heading text-sm text-ink shadow-md"
            >
              <FilterIcon className="size-4" />
              <span>{labels.filters}</span>
              {activeFilterCount > 0 ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-berry px-1.5 text-xs text-white">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          ) : null}
          {isLgUp ? (
            <button
              type="button"
              onClick={showWholeMap}
              aria-label={labels.showAllPins}
              title={labels.showAllPins}
              className="inline-flex size-10 items-center justify-center rounded-full border border-brand-200 bg-white/95 text-ink shadow-md"
            >
              <WholeMapIcon className="size-4" />
            </button>
          ) : null}
          {regionControl}
          {!isLgUp ? (
            <button
              type="button"
              onClick={showWholeMap}
              aria-label={labels.showAllPins}
              title={labels.showAllPins}
              className="inline-flex size-10 items-center justify-center rounded-full border border-brand-200 bg-white/95 text-ink shadow-md"
            >
              <WholeMapIcon className="size-4" />
            </button>
          ) : null}
        </div>
      </section>

      {isLgUp ? (
        <aside className="relative flex min-h-0 w-full flex-col overflow-hidden border-t border-brand-200 bg-fond lg:w-[min(100%,28rem)] lg:border-l lg:border-t-0 dark:border-white/10 dark:bg-ink">
          <div className="h-1.5 shrink-0 bg-[url('/brand/htgf-gradient.webp')] bg-cover" aria-hidden />
          <div className="shrink-0 border-b border-brand-200 bg-fond px-3 py-2 dark:border-white/10 dark:bg-ink">
            <CompanySearch value={listQuery} onChange={onListQuery} placeholder={labels.searchPlaceholder} />
          </div>
          <div
            data-map-list-scroll
            className="min-h-0 flex-1 overflow-y-auto"
            onMouseLeave={() => setHoveredId(null)}
          >
            {listBody}
          </div>
        </aside>
      ) : (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col transition-[height] duration-200 ease-out"
          style={{ height: SHEET_HEIGHT[sheetSnap] }}
        >
          <div className="pointer-events-auto flex h-full flex-col overflow-hidden rounded-t-2xl border border-b-0 border-brand-200 bg-fond shadow-[0_-8px_30px_rgba(34,31,25,0.18)] dark:border-white/10 dark:bg-ink">
            <button
              type="button"
              aria-label={labels.results}
              onClick={() =>
                setSheetSnap((current) => (current === "peek" ? "mid" : current === "mid" ? "full" : "peek"))
              }
              onPointerDown={onHandlePointerDown}
              onPointerMove={onHandlePointerMove}
              onPointerUp={() => {
                dragRef.current = null;
              }}
              onPointerCancel={() => {
                dragRef.current = null;
              }}
              className="flex shrink-0 touch-none flex-col items-center gap-2 px-4 pb-2 pt-2.5"
            >
              <span className="h-1 w-10 rounded-full bg-brand-200" />
              <span className="w-full text-left font-heading text-sm text-ink dark:text-fond">
                {resultsLabel}
              </span>
            </button>
            <div className="shrink-0 px-3 pb-2">
              <CompanySearch value={listQuery} onChange={onListQuery} placeholder={labels.searchPlaceholder} />
            </div>
            <div
              data-map-list-scroll
              className={
                sheetSnap === "peek"
                  ? "hidden"
                  : "min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]"
              }
            >
              {listBody}
            </div>
          </div>
        </div>
      )}

      {!isLgUp && mobileFilters && filtersOpen ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label={labels.closeFilters}
            className="absolute inset-0 bg-ink/45"
            onClick={() => setFiltersOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={labels.filters}
            className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-hidden rounded-t-2xl bg-fond shadow-2xl dark:bg-ink"
          >
            <div className="flex items-center justify-between border-b border-brand-200 px-4 py-3 dark:border-white/10">
              <p className="font-heading text-base text-ink dark:text-fond">{labels.filters}</p>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="inline-flex size-10 items-center justify-center rounded-full text-ink hover:bg-white dark:text-fond"
                aria-label={labels.closeFilters}
              >
                <CloseIcon className="size-5" />
              </button>
            </div>
            <div className="max-h-[calc(92dvh-4rem)] overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {mobileFilters}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
