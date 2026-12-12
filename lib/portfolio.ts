import portfolioFile from "@/data/portfolio.json";

export const COMPANY_STATUSES = ["active", "exited", "ipo"] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const CANONICAL_STAGES = ["pre-seed", "seed", "series-a"] as const;

export const BUNDESLAND_CODES = [
  "BW",
  "BY",
  "BE",
  "BB",
  "HB",
  "HH",
  "HE",
  "MV",
  "NI",
  "NW",
  "RP",
  "SL",
  "SN",
  "ST",
  "SH",
  "TH",
  "INT",
] as const;

export type BundeslandCode = (typeof BUNDESLAND_CODES)[number];

const STAGE_RANK: Record<string, number> = {
  "pre-seed": 0,
  seed: 1,
  "series-a": 2,
  "series-b": 3,
  "series-c": 4,
  "series-d": 5,
  "series-e": 6,
  "series-f": 7,
};

export type LocalizedText = { de: string; en: string };

export type Office = {
  role: "hq" | "office";
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string | null;
  bundesland: string | null;
  latitude: number | null;
  longitude: number | null;
};

const CITY_EQUIV: Record<string, string> = {
  munich: "munchen",
  cologne: "koln",
  nuremberg: "nurnberg",
  nurnberg: "nurnberg",
  "frankfurt am main": "frankfurt",
};

export function foldCity(value: string): string {
  const text = value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ß/g, "ss")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return CITY_EQUIV[text] ?? text;
}

/** True when two place names are the same city, including Munich/München. */
export function sameCity(left: string | null | undefined, right: string | null | undefined): boolean {
  if (!left || !right) return false;
  const a = foldCity(left.split(",")[0] ?? "");
  const b = foldCity(right.split(",")[0] ?? "");
  if (!a || !b) return false;
  return a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);
}

export type CompanyPin = {
  latitude: number;
  longitude: number;
  source: string;
};

export type Company = {
  id: string;
  slug: string;
  name: string;
  status: CompanyStatus;
  sectors: string[];
  sectorGuessed: boolean;
  streetMissing: boolean;
  stage: string | null;
  bundesland: string | null;
  foundedYear: number | null;
  investedSince: number | null;
  shortDescription: LocalizedText;
  longDescription: LocalizedText;
  website: string | null;
  logoUrl: string | null;
  logoMissing: boolean;
  management: { name: string }[];
  offices: Office[];
  pin: CompanyPin | null;
  htgfUrl: string | null;
  hqCity: string | null;
  sources: string[];
};

export type MapCompany = {
  id: string;
  slug: string;
  name: string;
  status: CompanyStatus;
  sectors: string[];
  stage: string | null;
  stageLabel: string | null;
  foundedYear: number | null;
  shortDescription: string;
  logoUrl: string | null;
  logoMissing: boolean;
  latitude: number | null;
  longitude: number | null;
};

export type MapRegion = "germany" | "europe" | "us";
export type YearBasis = "founded" | "invested";

export type PortfolioQuery = {
  q?: string;
  status?: CompanyStatus[];
  sectors?: string[];
  sectorMatch?: "any" | "all";
  stage?: string;
  bundesland?: string;
  yearBasis?: YearBasis;
  yearFrom?: number;
  yearTo?: number;
  /** Default is Germany. Europe and the U.S. are the other two maps. */
  region?: "europe" | "us";
};

type PortfolioFile = {
  generatedFrom?: string[];
  photoPolicy?: string;
  companies: Company[];
};

const file = portfolioFile as PortfolioFile;

export function allCompanies(): Company[] {
  return file.companies;
}

export function photoPolicy(): string {
  return file.photoPolicy ?? "none";
}

export function companyBySlug(slug: string): Company | undefined {
  return file.companies.find((company) => company.slug === slug);
}

export function textFor(locale: string, value: LocalizedText | undefined): string {
  if (!value) return "";
  if (locale === "en") return value.en || value.de || "";
  return value.de || value.en || "";
}

export function stageOptions(): string[] {
  const present = new Set<string>();
  for (const company of file.companies) {
    if (company.stage) present.add(company.stage);
  }
  const ordered = [...CANONICAL_STAGES];
  const extras = [...present]
    .filter((stage) => !ordered.includes(stage as (typeof CANONICAL_STAGES)[number]))
    .sort((a, b) => (STAGE_RANK[a] ?? 99) - (STAGE_RANK[b] ?? 99) || a.localeCompare(b));
  return [...ordered, ...extras];
}

export function sectorOptions(): string[] {
  const counts = new Map<string, number>();
  for (const company of file.companies) {
    for (const sector of company.sectors) {
      counts.set(sector, (counts.get(sector) ?? 0) + 1);
    }
  }
  return [...counts.keys()].sort((a, b) => a.localeCompare(b, "de"));
}

export function bundeslandOptions(): string[] {
  const present = new Set(
    file.companies
      .map((company) => company.bundesland)
      .filter((code): code is string => Boolean(code)),
  );
  return BUNDESLAND_CODES.filter((code) => present.has(code));
}

export function foundedYears(): number[] {
  return yearsOf((company) => company.foundedYear);
}

export function investedYears(): number[] {
  return yearsOf((company) => company.investedSince);
}

function yearsOf(read: (company: Company) => number | null): number[] {
  const years = new Set<number>();
  for (const company of file.companies) {
    const year = read(company);
    if (year) years.add(year);
  }
  return [...years].sort((a, b) => a - b);
}

const US_COUNTRY = /^(united states(?: of america)?|usa|u\.s\.a\.|u\.s\.)$/i;

/** Germany, Europe outside Germany, the United States, or no place we can put on a map. */
export function companyMapRegion(company: Company): MapRegion | "unplaced" {
  if (company.bundesland !== "INT") return "germany";
  const country = company.offices.find((office) => office.country)?.country?.trim() ?? "";
  const city = company.hqCity?.trim() ?? "";
  if (US_COUNTRY.test(country) || /,\s*(usa|united states)$/i.test(city)) return "us";
  if (!country && (!city || /^international$/i.test(city))) return "unplaced";
  return "europe";
}

function includesText(haystack: string, needle: string) {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export function filterCompanies(query: PortfolioQuery): Company[] {
  const needle = query.q?.trim();
  const statuses = query.status?.filter((status) =>
    COMPANY_STATUSES.includes(status),
  );
  const sectors = query.sectors?.filter(Boolean) ?? [];
  const matchAll = query.sectorMatch === "all";

  const rows = file.companies.filter((company) => {
    if (statuses && statuses.length > 0 && !statuses.includes(company.status)) {
      return false;
    }
    if (sectors.length > 0) {
      const has = (sector: string) => company.sectors.includes(sector);
      if (matchAll ? !sectors.every(has) : !sectors.some(has)) return false;
    }
    if (query.stage && company.stage !== query.stage) return false;
    if (query.bundesland && company.bundesland !== query.bundesland) return false;
    const placed = companyMapRegion(company);
    const wanted: MapRegion =
      query.region === "europe" || query.region === "us" ? query.region : "germany";
    if (placed === "unplaced") {
      if (!needle) return false;
    } else if (placed !== wanted) {
      return false;
    }
    if (query.yearFrom || query.yearTo) {
      const year = query.yearBasis === "invested" ? company.investedSince : company.foundedYear;
      if (!year) return false;
      if (query.yearFrom && year < query.yearFrom) return false;
      if (query.yearTo && year > query.yearTo) return false;
    }
    if (needle) {
      const blob = [
        company.name,
        company.shortDescription.de,
        company.shortDescription.en,
        company.longDescription.de,
        company.longDescription.en,
        company.sectors.join(" "),
        company.hqCity ?? "",
        company.website ?? "",
        company.offices.map((office) => office.city ?? "").join(" "),
      ].join("\n");
      if (!includesText(blob, needle)) return false;
    }
    return true;
  });

  return rows.sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export function toMapCompany(
  company: Company,
  locale: string,
  stageLabel: string | null,
): MapCompany {
  const pin = company.pin;
  const latitude =
    pin && Number.isFinite(pin.latitude) ? pin.latitude : null;
  const longitude =
    pin && Number.isFinite(pin.longitude) ? pin.longitude : null;
  return {
    id: company.id,
    slug: company.slug,
    name: company.name,
    status: company.status,
    sectors: company.sectors,
    stage: company.stage,
    stageLabel,
    foundedYear: company.foundedYear,
    shortDescription:
      textFor(locale, company.longDescription) || textFor(locale, company.shortDescription),
    logoUrl: company.logoUrl,
    logoMissing: company.logoMissing || !company.logoUrl,
    latitude: latitude != null && longitude != null ? latitude : null,
    longitude: latitude != null && longitude != null ? longitude : null,
  };
}

export const STATUS_COLORS: Record<CompanyStatus, { map: string; selected: string }> = {
  active: { map: "#FF4B2B", selected: "#FF4B2B" },
  exited: { map: "#00A8B5", selected: "#00A8B5" },
  ipo: { map: "#F0B400", selected: "#F0B400" },
};
