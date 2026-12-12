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

export type PortfolioQuery = {
  q?: string;
  status?: CompanyStatus[];
  sectors?: string[];
  sectorMatch?: "any" | "all";
  stage?: string;
  bundesland?: string;
  foundedFrom?: number;
  foundedTo?: number;
  /** Default is the Germany map. "world" is the outside-Germany set. */
  region?: "world";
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
  const years = new Set<number>();
  for (const company of file.companies) {
    if (company.foundedYear) years.add(company.foundedYear);
  }
  return [...years].sort((a, b) => a - b);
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
    const outsideGermany = company.bundesland === "INT";
    if (query.region === "world" ? !outsideGermany : outsideGermany) return false;
    if (query.foundedFrom || query.foundedTo) {
      if (!company.foundedYear) return false;
      if (query.foundedFrom && company.foundedYear < query.foundedFrom) return false;
      if (query.foundedTo && company.foundedYear > query.foundedTo) return false;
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
    shortDescription: textFor(locale, company.shortDescription),
    logoUrl: company.logoUrl,
    logoMissing: company.logoMissing || !company.logoUrl,
    latitude: latitude != null && longitude != null ? latitude : null,
    longitude: latitude != null && longitude != null ? longitude : null,
  };
}

export const STATUS_COLORS: Record<CompanyStatus, { map: string; selected: string }> = {
  active: { map: "#FA6446", selected: "#221F19" },
  exited: { map: "#64C2C8", selected: "#221F19" },
  ipo: { map: "#D9D464", selected: "#221F19" },
};
