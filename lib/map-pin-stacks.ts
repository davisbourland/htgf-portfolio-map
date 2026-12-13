import type { CompanyStatus, MapCompany } from "@/lib/portfolio";

/** Five decimal degrees. Shared city coordinates stack into one pin. */
const COORD_DECIMALS = 5;

const STATUS_RANK: Record<CompanyStatus, number> = {
  active: 0,
  exited: 1,
  ipo: 2,
};

export type CompanyGeoFeature = {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: {
    id: string;
    slug: string;
    name: string;
    status: CompanyStatus;
  };
};

export type MapPinStack = {
  id: string;
  coordinates: [number, number];
  status: CompanyStatus;
  stackSize: number;
  members: CompanyGeoFeature[];
};

export function geoFeaturesFromCompanies(companies: MapCompany[]): CompanyGeoFeature[] {
  const features: CompanyGeoFeature[] = [];
  for (const company of companies) {
    if (company.latitude == null || company.longitude == null) continue;
    features.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [company.longitude, company.latitude],
      },
      properties: {
        id: company.id,
        slug: company.slug,
        name: company.name,
        status: company.status,
      },
    });
  }
  return features;
}

function sortMembers(members: CompanyGeoFeature[]): CompanyGeoFeature[] {
  return [...members].sort((a, b) => {
    const statusDelta =
      (STATUS_RANK[a.properties.status] ?? 9) - (STATUS_RANK[b.properties.status] ?? 9);
    if (statusDelta !== 0) return statusDelta;
    return a.properties.name.localeCompare(b.properties.name, "de");
  });
}

/** One map pin per rounded coordinate. Colocated headquarters share a stack. */
export function groupMapPinsByLocation(features: CompanyGeoFeature[]): MapPinStack[] {
  const groups = new Map<string, CompanyGeoFeature[]>();
  for (const feature of features) {
    const [lng, lat] = feature.geometry.coordinates;
    const key = `${lng.toFixed(COORD_DECIMALS)},${lat.toFixed(COORD_DECIMALS)}`;
    const list = groups.get(key);
    if (list) list.push(feature);
    else groups.set(key, [feature]);
  }

  const pins: MapPinStack[] = [];
  for (const members of groups.values()) {
    const sorted = sortMembers(members);
    const head = sorted[0];
    pins.push({
      id: head.properties.id,
      coordinates: head.geometry.coordinates,
      status: head.properties.status,
      stackSize: sorted.length,
      members: sorted,
    });
  }
  return pins;
}

export function stackedPinToFeature(pin: MapPinStack) {
  const head = pin.members[0].properties;
  return {
    type: "Feature" as const,
    id: pin.id,
    geometry: { type: "Point" as const, coordinates: pin.coordinates },
    properties: {
      id: pin.id,
      slug: head.slug,
      name: head.name,
      status: pin.status,
      stackSize: pin.stackSize,
      memberIds: pin.members.map((member) => member.properties.id).join(","),
    },
  };
}

export function parseMemberIds(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}
