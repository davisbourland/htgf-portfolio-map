"use client";

import { useEffect, useMemo, useState } from "react";
import { MapBrowseShell } from "@/components/map-browse-shell";
import {
  PortfolioFilters,
  RegionPill,
  type FilterLabels,
} from "@/components/portfolio-filters";
import {
  buildMapHref,
  filterMapCompanies,
  mapPortfolioCompanyCount,
  portfolioQueryToSearch,
  pushMapUrl,
  selectedRegions,
  type CompanyStatus,
  type MapCompany,
  type PortfolioQuery,
} from "@/lib/portfolio";

export function MapPageClient({
  locale,
  companies,
  initialQuery,
  sectors,
  rounds,
  states,
  investedYears,
  labels,
  statusLabels,
  shellLabels,
  loadingLabel,
}: {
  locale: string;
  companies: MapCompany[];
  initialQuery: PortfolioQuery;
  sectors: string[];
  rounds: string[];
  states: string[];
  investedYears: number[];
  labels: FilterLabels;
  statusLabels: Record<CompanyStatus, string>;
  shellLabels: {
    results: string;
    searchPlaceholder: string;
    noResults: string;
    noMapPoints: string;
    viewProfile: string;
    pinCount: string;
    chooseCompany: string;
    filters: string;
    closeFilters: string;
    showAllPins: string;
  };
  loadingLabel: string;
}) {
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    function onPopState() {
      setQuery(parseQueryFromLocation());
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function applyQuery(next: PortfolioQuery) {
    setQuery(next);
    pushMapUrl(buildMapHref(locale, next));
  }

  const visibleCompanies = useMemo(
    () => filterMapCompanies(companies, query),
    [companies, query],
  );
  const companyCount = useMemo(
    () => mapPortfolioCompanyCount(companies, query),
    [companies, query],
  );
  const views = selectedRegions(query);
  const geoQuery = portfolioQueryToSearch(query);
  const activeFilterCount = [
    query.status?.length ? "status" : undefined,
    query.sectors?.length ? "sector" : undefined,
    query.stage,
    query.lastRounds?.length ? "round" : undefined,
    query.bundesland,
    query.investedYears?.length ? "invested" : undefined,
  ].filter(Boolean).length;

  const filterProps = {
    locale,
    sectors,
    rounds,
    states,
    investedYears,
    current: query,
    labels,
    onQueryChange: applyQuery,
  };

  return (
    <div className="flex min-h-0 w-full max-w-full flex-1 flex-col overflow-hidden">
      <div className="hidden shrink-0 border-b border-brand-200 bg-white px-4 py-2 lg:block lg:px-6 dark:border-white/10 dark:bg-ink">
        <PortfolioFilters {...filterProps} variant="bar" />
      </div>
      <MapBrowseShell
        companies={visibleCompanies}
        geoQuery={geoQuery}
        statusLabels={statusLabels}
        loadingLabel={loadingLabel}
        companyCount={companyCount}
        views={views}
        labels={shellLabels}
        regionControl={
          <RegionPill current={query} labels={labels} onQueryChange={applyQuery} />
        }
        mobileFilters={<PortfolioFilters {...filterProps} variant="sheet" />}
        activeFilterCount={activeFilterCount}
      />
    </div>
  );
}

function parseQueryFromLocation(): PortfolioQuery {
  const params = new URLSearchParams(window.location.search);
  const statuses = params
    .getAll("status")
    .map((value) => value.trim())
    .filter(Boolean);
  const sectors = params
    .getAll("sector")
    .map((value) => value.trim())
    .filter(Boolean);
  const rounds = params
    .getAll("round")
    .map((value) => value.trim())
    .filter(Boolean);
  const invested = params
    .getAll("invested")
    .map((value) => value.trim())
    .filter((value) => /^\d{4}$/.test(value))
    .map(Number);
  const areas = new Set(params.getAll("area").map((value) => value.trim()).filter(Boolean));
  const legacy = params.get("region")?.trim();
  if (legacy === "europe") areas.add("eu");
  if (legacy === "us") areas.add("us");

  let regions: PortfolioQuery["regions"];
  if (areas.has("us")) regions = ["us"];
  else {
    const next: NonNullable<PortfolioQuery["regions"]> = [];
    if (areas.has("de") || areas.has("germany")) next.push("germany");
    if (areas.has("eu") || areas.has("europe")) next.push("europe");
    if (next.length && !(next.length === 1 && next[0] === "germany")) regions = next;
  }

  return {
    status: statuses.length
      ? (statuses.filter((status) =>
          status === "active" || status === "exited" || status === "ipo",
        ) as NonNullable<PortfolioQuery["status"]>)
      : undefined,
    sectors: sectors.length ? sectors : undefined,
    sectorMatch: params.get("sectorMatch") === "all" ? "all" : "any",
    stage: params.get("stage")?.trim() || undefined,
    lastRounds: rounds.length ? rounds : undefined,
    bundesland: params.get("bundesland")?.trim() || undefined,
    investedYears: invested.length ? [...new Set(invested)].sort((a, b) => a - b) : undefined,
    regions,
  };
}
