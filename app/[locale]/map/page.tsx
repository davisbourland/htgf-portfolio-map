import { getTranslations, setRequestLocale } from "next-intl/server";
import { MapBrowseShell } from "@/components/map-browse-shell";
import { PortfolioFilters, type FilterLabels } from "@/components/portfolio-filters";
import {
  COMPANY_STATUSES,
  bundeslandOptions,
  filterCompanies,
  foundedYears,
  sectorOptions,
  stageOptions,
  toMapCompany,
  type CompanyStatus,
  type PortfolioQuery,
} from "@/lib/portfolio";

type MapPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function readString(
  raw: Record<string, string | string[] | undefined>,
  key: string,
): string | undefined {
  const value = raw[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readList(
  raw: Record<string, string | string[] | undefined>,
  key: string,
): string[] | undefined {
  const value = raw[key];
  const items = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const cleaned = items.map((item) => item.trim()).filter(Boolean);
  return cleaned.length ? cleaned : undefined;
}

function readYear(
  raw: Record<string, string | string[] | undefined>,
  key: string,
): number | undefined {
  const value = readString(raw, key);
  if (!value || !/^\d{4}$/.test(value)) return undefined;
  return Number(value);
}

function buildGeoQuery(raw: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string" && value.trim()) params.set(key, value);
    else if (Array.isArray(value)) {
      for (const item of value) {
        if (item.trim()) params.append(key, item);
      }
    }
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export default async function MapPage({ params, searchParams }: MapPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("MapPage");
  const tStatus = await getTranslations("Status");
  const tStage = await getTranslations("Stage");
  const tStates = await getTranslations("States");
  const raw = await searchParams;

  const statuses = readList(raw, "status")?.filter((status): status is CompanyStatus =>
    COMPANY_STATUSES.includes(status as CompanyStatus),
  );
  const query: PortfolioQuery = {
    q: readString(raw, "q"),
    status: statuses,
    sectors: readList(raw, "sector"),
    sectorMatch: readString(raw, "sectorMatch") === "all" ? "all" : "any",
    stage: readString(raw, "stage"),
    bundesland: readString(raw, "bundesland"),
    foundedFrom: readYear(raw, "foundedFrom"),
    foundedTo: readYear(raw, "foundedTo"),
    region: readString(raw, "region") === "world" ? "world" : undefined,
  };

  const companies = filterCompanies(query);
  const stages = stageOptions();
  const stageLabels = Object.fromEntries(
    stages.map((stage) => [stage, tStage.has(stage) ? tStage(stage) : stage]),
  );
  const stateCodes = bundeslandOptions().filter((code) => code !== "INT");
  const stateLabels = Object.fromEntries(
    stateCodes.map((code) => [code, tStates(code)]),
  );
  const statusLabels = {
    active: tStatus("active"),
    exited: tStatus("exited"),
    ipo: tStatus("ipo"),
  } satisfies Record<CompanyStatus, string>;

  const labels: FilterLabels = {
    searchPlaceholder: t("searchPlaceholder"),
    searchButton: t("searchButton"),
    resetButton: t("resetButton"),
    status: t("status"),
    sector: t("sector"),
    allSectors: t("allSectors"),
    sectorsSelected: t("sectorsSelected", { count: "{count}" }),
    clearSectors: t("clearSectors"),
    sectorMatchAny: t("sectorMatchAny"),
    sectorMatchAll: t("sectorMatchAll"),
    sectorMatchLabel: t("sectorMatchLabel"),
    stage: t("stage"),
    allStages: t("allStages"),
    bundesland: t("bundesland"),
    allStates: t("allStates"),
    foundedFrom: t("foundedFrom"),
    foundedTo: t("foundedTo"),
    anyYear: t("anyYear"),
    statusLabels,
    stageLabels,
    stateLabels,
    regionLabel: t("regionLabel"),
    regionGermany: t("regionGermany"),
    regionWorld: t("regionWorld"),
  };

  const filters = (
    <PortfolioFilters
      locale={locale}
      sectors={sectorOptions()}
      stages={stages}
      states={stateCodes}
      years={foundedYears()}
      current={query}
      labels={labels}
    />
  );

  const activeFilterCount = [
    query.q,
    query.status?.length ? "status" : undefined,
    query.sectors?.length ? "sector" : undefined,
    query.stage,
    query.bundesland,
    query.foundedFrom ? "from" : undefined,
    query.foundedTo ? "to" : undefined,
  ].filter(Boolean).length;

  const mapCompanies = companies.map((company) =>
    toMapCompany(company, locale, company.stage ? stageLabels[company.stage] ?? company.stage : null),
  );

  return (
    <div className="flex h-[calc(100dvh-4.5rem)] flex-col overflow-hidden lg:h-[calc(100dvh-7.75rem)]">
      <div className="hidden shrink-0 border-b border-brand-200 bg-fond px-4 py-3 lg:block lg:px-6 dark:border-white/10 dark:bg-ink">
        {filters}
      </div>
      <MapBrowseShell
        locale={locale}
        companies={mapCompanies}
        geoQuery={buildGeoQuery(raw)}
        statusLabels={statusLabels}
        loadingLabel={t("loadingMap")}
        view={query.region === "world" ? "world" : "germany"}
        labels={{
          results: t("results", { count: companies.length }),
          noResults: t("noResults"),
          noMapPoints: t("noMapPoints"),
          viewProfile: t("viewProfile"),
          pinCount: t("pinCount", { count: "{count}" }),
          chooseCompany: t("chooseCompany"),
          filters: t("filters"),
          closeFilters: t("closeFilters"),
          showAllPins: t("showAllPins"),
          regionLabel: t("regionLabel"),
          regionGermany: t("regionGermany"),
          regionWorld: t("regionWorld"),
        }}
        mobileFilters={filters}
        activeFilterCount={activeFilterCount}
      />
    </div>
  );
}
