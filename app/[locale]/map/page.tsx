import { getTranslations, setRequestLocale } from "next-intl/server";
import { MapBrowseShell } from "@/components/map-browse-shell";
import { PortfolioFilters, type FilterLabels } from "@/components/portfolio-filters";
import {
  COMPANY_STATUSES,
  bundeslandOptions,
  filterCompanies,
  investedYears,
  lastRoundOptions,
  portfolioCompanyCount,
  sectorOptions,
  selectedRegions,
  stageOptions,
  toMapCompany,
  type CompanyStatus,
  type MapRegion,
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

function readYears(
  raw: Record<string, string | string[] | undefined>,
  key: string,
): number[] | undefined {
  const years = (readList(raw, key) ?? [])
    .filter((value) => /^\d{4}$/.test(value))
    .map((value) => Number(value));
  const unique = [...new Set(years)].sort((a, b) => a - b);
  return unique.length ? unique : undefined;
}

function readRegions(raw: Record<string, string | string[] | undefined>): MapRegion[] | undefined {
  const tokens = new Set(readList(raw, "area") ?? []);
  const legacy = readString(raw, "region");
  if (legacy === "europe") tokens.add("eu");
  if (legacy === "us") tokens.add("us");
  const regions: MapRegion[] = [];
  if (tokens.has("us")) return ["us"];
  if (tokens.has("de") || tokens.has("germany")) regions.push("germany");
  if (tokens.has("eu") || tokens.has("europe")) regions.push("europe");
  if (!regions.length) return undefined;
  if (regions.length === 1 && regions[0] === "germany") return undefined;
  return regions;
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
    status: statuses,
    sectors: readList(raw, "sector"),
    sectorMatch: readString(raw, "sectorMatch") === "all" ? "all" : "any",
    stage: readString(raw, "stage"),
    lastRounds: readList(raw, "round"),
    bundesland: readString(raw, "bundesland"),
    investedYears: readYears(raw, "invested"),
    regions: readRegions(raw),
  };

  const companies = filterCompanies(query);
  const rounds = lastRoundOptions();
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
    statusAll: t("statusAll"),
    sector: t("sector"),
    allSectors: t("allSectors"),
    sectorsSelected: t("sectorsSelected", { count: "{count}" }),
    clearSectors: t("clearSectors"),
    sectorMatchAny: t("sectorMatchAny"),
    sectorMatchAll: t("sectorMatchAll"),
    sectorMatchLabel: t("sectorMatchLabel"),
    stage: t("stage"),
    allStages: t("allStages"),
    roundsSelected: t("roundsSelected", { count: "{count}" }),
    bundesland: t("bundesland"),
    allStates: t("allStates"),
    yearBasisInvested: t("yearBasisInvested"),
    yearsSelected: t("yearsSelected", { count: "{count}" }),
    anyYear: t("anyYear"),
    statusLabels,
    stateLabels,
    regionLabel: t("regionLabel"),
    regionGermany: t("regionGermany"),
    regionEurope: t("regionEurope"),
    regionUs: t("regionUs"),
  };

  const filterProps = {
    locale,
    sectors: sectorOptions(),
    rounds,
    states: stateCodes,
    investedYears: investedYears(),
    current: query,
    labels,
  };

  const activeFilterCount = [
    query.status?.length ? "status" : undefined,
    query.sectors?.length ? "sector" : undefined,
    query.stage,
    query.lastRounds?.length ? "round" : undefined,
    query.bundesland,
    query.investedYears?.length ? "invested" : undefined,
  ].filter(Boolean).length;

  const mapCompanies = companies.map((company) =>
    toMapCompany(company, locale, company.stage ? stageLabels[company.stage] ?? company.stage : null),
  );

  return (
    <div className="flex min-h-0 w-full max-w-full flex-1 flex-col overflow-hidden">
      <div className="hidden shrink-0 border-b border-brand-200 bg-white px-4 py-2 lg:block lg:px-6 dark:border-white/10 dark:bg-ink">
        <PortfolioFilters {...filterProps} variant="bar" />
      </div>
      <MapBrowseShell
        companies={mapCompanies}
        geoQuery={buildGeoQuery(raw)}
        statusLabels={statusLabels}
        loadingLabel={t("loadingMap")}
        companyCount={portfolioCompanyCount(query)}
        views={selectedRegions(query)}
        labels={{
          results: t("results", { count: "{count}" }),
          searchPlaceholder: t("searchPlaceholder"),
          noResults: t("noResults"),
          noMapPoints: t("noMapPoints"),
          viewProfile: t("viewProfile"),
          pinCount: t("pinCount", { count: "{count}" }),
          chooseCompany: t("chooseCompany"),
          filters: t("filters"),
          closeFilters: t("closeFilters"),
          showAllPins: t("showAllPins"),
        }}
        mobileFilters={<PortfolioFilters {...filterProps} variant="sheet" />}
        activeFilterCount={activeFilterCount}
      />
    </div>
  );
}
