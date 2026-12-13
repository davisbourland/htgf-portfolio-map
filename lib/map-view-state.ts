const STORAGE_KEY = "htgf-portfolio.map-view";

export type MapViewState = {
  center: [number, number];
  zoom: number;
  geoQuery: string;
  selectedId: string | null;
  /** Open stacked-pin chooser; kept across locale switches. */
  pickerStackId: string | null;
};

function canUseSessionStorage() {
  return typeof window !== "undefined" && typeof sessionStorage !== "undefined";
}

function parseId(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value;
  if (value === null) return null;
  return null;
}

export function readMapViewState(): MapViewState | null {
  if (!canUseSessionStorage()) return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MapViewState>;
    if (
      !Array.isArray(parsed.center) ||
      parsed.center.length !== 2 ||
      typeof parsed.center[0] !== "number" ||
      typeof parsed.center[1] !== "number" ||
      typeof parsed.zoom !== "number" ||
      typeof parsed.geoQuery !== "string"
    ) {
      return null;
    }
    return {
      center: [parsed.center[0], parsed.center[1]],
      zoom: parsed.zoom,
      geoQuery: parsed.geoQuery,
      selectedId: parseId(parsed.selectedId),
      pickerStackId: parseId(parsed.pickerStackId),
    };
  } catch {
    return null;
  }
}

export function writeMapViewState(state: MapViewState) {
  if (!canUseSessionStorage()) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / private-mode failures.
  }
}

/** Profile pages must not overwrite the browse camera. */
export function isBrowseMapQuery(geoQuery: string) {
  return !geoQuery.startsWith("profile:");
}

export function writeBrowseMapViewState(state: MapViewState) {
  if (!isBrowseMapQuery(state.geoQuery)) return;
  writeMapViewState(state);
}

export function clearMapViewState() {
  if (!canUseSessionStorage()) return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore private-mode failures.
  }
}

export function readMapViewForQuery(geoQuery: string): MapViewState | null {
  const saved = readMapViewState();
  if (!saved || saved.geoQuery !== geoQuery) return null;
  return saved;
}
