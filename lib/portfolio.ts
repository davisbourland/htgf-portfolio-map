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
  /** Latest funding round for an active company. Absent for exited and IPO companies. */
  lastRound?: string | null;
  /** Article for that round, or the HTGF company page when no announcement was found. */
  lastRoundUrl?: string | null;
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
  lastRound: string | null;
  lastRoundUrl: string | null;
  foundedYear: number | null;
  investedSince: number | null;
  bundesland: string | null;
  mapRegion: MapRegion | "unplaced";
  shortDescription: string;
  logoUrl: string | null;
  logoMissing: boolean;
  website: string | null;
  latitude: number | null;
  longitude: number | null;
  htgfUrl: string;
  /** No country on file. Shown in the list only while a search matches. */
  unplaced: boolean;
  /**
   * Google Maps URL from data already on the company.
   * Prefers the business place listing at the pin when Google has one; otherwise
   * searches the company name with the stored postal address or pinned city.
   * Null when there is no pin and no usable address.
   */
  mapsUrl: string | null;
};

export type MapRegion = "germany" | "europe" | "us";

export type PortfolioQuery = {
  q?: string;
  status?: CompanyStatus[];
  sectors?: string[];
  stage?: string;
  /** Last funding rounds to include. Empty or missing means every company. */
  lastRounds?: string[];
  bundesland?: string;
  /** Founded years to include. Empty means every year. */
  foundedYears?: number[];
  /** Years HTGF invested to include. Empty means every year. */
  investedYears?: number[];
  /**
   * Regions on the map. Germany and Europe can be combined.
   * The U.S. is exclusive. Missing means Germany only.
   */
  regions?: MapRegion[];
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

/** English round names, in menu order. Both locales show these words. */
export const ROUND_TYPES = [
  "Pre-Seed",
  "Seed",
  "Series A",
  "Series B",
  "Series C & beyond",
  "Growth",
  "Financing round",
] as const;

/** Fold a researched round label into one of the seven filter types. */
export function canonicalRound(raw: string): string {
  const text = raw.trim().toLowerCase().replace(/[_/]+/g, " ").replace(/\s+/g, " ");
  if (!text) return "";
  if (text.includes("pre-seed") || text.includes("pre seed")) return "Pre-Seed";
  if (/\bseed\b/.test(text)) return "Seed";
  if (/series\s*a(?:\d|\+)?\b/.test(text) || text.includes("pre-series") || text.includes("pre series")) {
    return "Series A";
  }
  if (/series\s*b(?:\d|\+)?\b/.test(text)) return "Series B";
  if (
    /series\s*[cdef](?:\d|\+)?\b/.test(text) ||
    text.includes("series c+") ||
    text.includes("series c & beyond")
  ) {
    return "Series C & beyond";
  }
  if (text.includes("wachstum") || /\bgrowth\b/.test(text) || text.includes("strategic")) return "Growth";
  return "Financing round";
}

export function lastRoundOptions(): string[] {
  const present = new Set<string>();
  for (const company of file.companies) {
    if (company.lastRound) present.add(canonicalRound(company.lastRound));
  }
  return ROUND_TYPES.filter((label) => present.has(label));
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
const GERMANY_COUNTRY = /^(germany|deutschland|de)$/i;

/** Office the pin and listing address come from: HQ when present, otherwise the first office. */
function displayedOffice(company: Company): Office | undefined {
  return company.offices.find((office) => office.role === "hq") ?? company.offices[0];
}

/** Germany, Europe outside Germany, the United States, or no place we can put on a map. */
export function companyMapRegion(company: Company): MapRegion | "unplaced" {
  if (company.bundesland !== "INT") return "germany";
  const office = displayedOffice(company);
  const country = office?.country?.trim() || company.offices.find((item) => item.country)?.country?.trim() || "";
  const city = company.hqCity?.trim() ?? "";
  if (US_COUNTRY.test(country) || /,\s*(usa|united states)$/i.test(city)) return "us";
  // HTGF can list an international Hauptsitz while the stored street is in Germany.
  if (GERMANY_COUNTRY.test(country)) return "germany";
  if (!country && (!city || /^international$/i.test(city))) return "unplaced";
  return "europe";
}

/** Germany is the default. The U.S. replaces Germany and Europe. */
export function selectedRegions(query: PortfolioQuery): MapRegion[] {
  const regions = query.regions?.filter(
    (region): region is MapRegion => region === "germany" || region === "europe" || region === "us",
  );
  if (!regions?.length) return ["germany"];
  if (regions.includes("us")) return ["us"];
  return regions;
}

function includesText(haystack: string, needle: string) {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export function filterCompanies(
  query: PortfolioQuery,
  options?: { ignoreRegion?: boolean },
): Company[] {
  const needle = query.q?.trim();
  const statuses = query.status?.filter((status) =>
    COMPANY_STATUSES.includes(status),
  );
  const sectors = query.sectors?.filter(Boolean) ?? [];
  const ignoreRegion = options?.ignoreRegion === true;

  const rows = file.companies.filter((company) => {
    if (statuses && statuses.length > 0 && !statuses.includes(company.status)) {
      return false;
    }
    if (sectors.length > 0 && !sectors.some((sector) => company.sectors.includes(sector))) {
      return false;
    }
    if (query.stage && company.stage !== query.stage) return false;
    if (query.lastRounds?.length) {
      const wanted = new Set(query.lastRounds.map((round) => canonicalRound(round)));
      if (!wanted.has(canonicalRound(company.lastRound ?? ""))) return false;
    }
    const regions = selectedRegions(query);
    const germanyOnly = regions.length === 1 && regions[0] === "germany";
    if (query.bundesland && (ignoreRegion || germanyOnly) && company.bundesland !== query.bundesland) {
      return false;
    }
    if (!ignoreRegion) {
      const placed = companyMapRegion(company);
      if (placed !== "unplaced" && !regions.includes(placed)) return false;
    }
    if (query.foundedYears?.length) {
      if (!company.foundedYear || !query.foundedYears.includes(company.foundedYear)) return false;
    }
    if (query.investedYears?.length) {
      if (!company.investedSince || !query.investedYears.includes(company.investedSince)) return false;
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

/** Companies matching the filters, including every region. The map frame does not change this. */
export function portfolioCompanyCount(query: PortfolioQuery): number {
  return filterCompanies(query, { ignoreRegion: true }).length;
}

/** Client-side filter over map rows. Keeps the WebGL map mounted across attribute changes. */
export function filterMapCompanies(
  companies: MapCompany[],
  query: PortfolioQuery,
  options?: { ignoreRegion?: boolean },
): MapCompany[] {
  const statuses = query.status?.filter((status) => COMPANY_STATUSES.includes(status));
  const sectors = query.sectors?.filter(Boolean) ?? [];
  const ignoreRegion = options?.ignoreRegion === true;
  const regions = selectedRegions(query);
  const germanyOnly = regions.length === 1 && regions[0] === "germany";

  return companies.filter((company) => {
    if (statuses && statuses.length > 0 && !statuses.includes(company.status)) return false;
    if (sectors.length > 0 && !sectors.some((sector) => company.sectors.includes(sector))) {
      return false;
    }
    if (query.stage && company.stage !== query.stage) return false;
    if (query.lastRounds?.length) {
      const wanted = new Set(query.lastRounds.map((round) => canonicalRound(round)));
      if (!wanted.has(canonicalRound(company.lastRound ?? ""))) return false;
    }
    if (query.bundesland && (ignoreRegion || germanyOnly) && company.bundesland !== query.bundesland) {
      return false;
    }
    if (!ignoreRegion) {
      if (company.mapRegion !== "unplaced" && !regions.includes(company.mapRegion)) return false;
    }
    if (query.foundedYears?.length) {
      if (!company.foundedYear || !query.foundedYears.includes(company.foundedYear)) return false;
    }
    if (query.investedYears?.length) {
      if (!company.investedSince || !query.investedYears.includes(company.investedSince)) return false;
    }
    return true;
  });
}

export function mapPortfolioCompanyCount(companies: MapCompany[], query: PortfolioQuery): number {
  return filterMapCompanies(companies, query, { ignoreRegion: true }).length;
}

/** Search string for the map URL, including the leading `?` when non-empty. */
export function portfolioQueryToSearch(state: PortfolioQuery): string {
  const params = new URLSearchParams();
  if (state.q?.trim()) params.set("q", state.q.trim());
  for (const status of state.status ?? []) params.append("status", status);
  for (const sector of state.sectors ?? []) params.append("sector", sector);
  if (state.stage) params.set("stage", state.stage);
  for (const round of state.lastRounds ?? []) params.append("round", round);
  if (state.bundesland) params.set("bundesland", state.bundesland);
  for (const year of state.investedYears ?? []) params.append("invested", String(year));
  const regions = state.regions;
  if (regions?.includes("us")) params.append("area", "us");
  else if (regions && !(regions.length === 1 && regions[0] === "germany")) {
    if (regions.includes("germany")) params.append("area", "de");
    if (regions.includes("europe")) params.append("area", "eu");
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function buildMapHref(locale: string, state: PortfolioQuery) {
  return `/${locale}/map${portfolioQueryToSearch(state)}`;
}

/**
 * Update the address bar without asking the App Router to refetch the RSC tree.
 * Next's history patch skips router sync when the entry already carries `__NA`.
 */
export function pushMapUrl(href: string) {
  if (typeof window === "undefined") return;
  window.history.pushState(window.history.state, "", href);
}

function trimmed(value: string | null | undefined): string {
  return value?.trim() ?? "";
}

/** True for a city name we can search, not a placeholder such as "International". */
function isUsableCity(city: string): boolean {
  if (!city) return false;
  return !/^international$/i.test(city);
}

/**
 * Location text already on the company: full HQ postal address when a street is
 * present, otherwise the pinned city. Null when neither is usable.
 */
export function companyMapsLocation(company: Company): string | null {
  const office =
    company.offices.find((item) => item.role === "hq") ?? company.offices[0] ?? null;
  const street = trimmed(office?.street);
  const postalCode = trimmed(office?.postalCode);
  const city = trimmed(office?.city) || trimmed(company.hqCity);
  const country = trimmed(office?.country);
  const pin = company.pin;
  const hasPin = Boolean(
    pin && Number.isFinite(pin.latitude) && Number.isFinite(pin.longitude),
  );

  if (street) {
    const line = [street, [postalCode, city].filter(Boolean).join(" "), country]
      .filter(Boolean)
      .join(", ");
    return line || null;
  }

  if (hasPin && isUsableCity(city)) {
    return [city, country].filter(Boolean).join(", ");
  }

  return null;
}

/**
 * True when the company name is distinctive enough to include in a Maps search.
 * Short single-token names (e.g. "Ama") often match an unrelated same-named
 * business, so those searches should stay address-only.
 */
export function isDistinctiveMapsName(name: string): boolean {
  const tokens = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return false;
  if (tokens.length >= 2) return true;
  const token = tokens[0];
  if (/\d/.test(token)) return true;
  // Short one-word brands collide easily on Google (Ama, Samp, Till, troy…).
  if (token.length <= 5) return false;
  // Short all-caps-style acronyms are also risky even when slightly longer.
  if (token.length <= 6 && /^[a-z]+$/.test(token) && name === name.toUpperCase()) return false;
  return true;
}

function mapsSearchUrl(query: string, pin: CompanyPin | null): string {
  if (pin && Number.isFinite(pin.latitude) && Number.isFinite(pin.longitude)) {
    const path = encodeURIComponent(query).replace(/%20/g, "+");
    return `https://www.google.com/maps/search/${path}/@${pin.latitude},${pin.longitude},17z`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Google Maps URL that prefers the company place listing when the name is safe.
 * Distinctive names search "Name, address" so Maps can open the business card.
 * Ambiguous short names with a street use the postal address only, avoiding
 * wrong same-named companies. City-only rows still include the name.
 */
export function companyMapsUrl(company: Company): string | null {
  const location = companyMapsLocation(company);
  if (!location) return null;

  const name = trimmed(company.name);
  if (!name) return null;

  // Ambiguous short names (Ama, Till, WISE…) must not lead the query or Google
  // can open an unrelated same-named business. Use the stored location alone.
  const query = isDistinctiveMapsName(name) ? `${name}, ${location}` : location;

  return mapsSearchUrl(query, company.pin);
}

/** Hostname for a company site, without the scheme or a leading www. */
export function websiteHost(website: string): string {
  const trimmed = website.trim();
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withProtocol).hostname.replace(/^www\./i, "");
  } catch {
    return trimmed.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0] || trimmed;
  }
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
  const mapRegion = companyMapRegion(company);
  return {
    id: company.id,
    slug: company.slug,
    name: company.name,
    status: company.status,
    sectors: company.sectors,
    stage: company.stage,
    stageLabel,
    lastRound: company.lastRound ? canonicalRound(company.lastRound) : null,
    lastRoundUrl: company.lastRound ? company.lastRoundUrl ?? company.htgfUrl : null,
    foundedYear: company.foundedYear,
    investedSince: company.investedSince,
    bundesland: company.bundesland,
    mapRegion,
    shortDescription:
      textFor(locale, company.longDescription) || textFor(locale, company.shortDescription),
    logoUrl: company.logoUrl,
    logoMissing: company.logoMissing || !company.logoUrl,
    website: company.website,
    latitude: latitude != null && longitude != null ? latitude : null,
    longitude: latitude != null && longitude != null ? longitude : null,
    htgfUrl: company.htgfUrl ?? "",
    unplaced: mapRegion === "unplaced",
    mapsUrl: companyMapsUrl(company),
  };
}

export const STATUS_COLORS: Record<CompanyStatus, { map: string; selected: string }> = {
  active: { map: "#FF4B2B", selected: "#FF4B2B" },
  exited: { map: "#00A8B5", selected: "#00A8B5" },
  ipo: { map: "#F0B400", selected: "#F0B400" },
};
