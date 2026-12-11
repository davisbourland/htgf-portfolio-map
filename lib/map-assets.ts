import { loadMaplibre } from "@/lib/maplibre-runtime";

export const OPENFREEMAP_LIBERTY_STYLE =
  "https://tiles.openfreemap.org/styles/liberty";

let styleJsonPromise: Promise<unknown> | null = null;

export function loadOpenFreeMapStyleJson(): Promise<unknown> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Map style can only load in the browser"));
  }

  if (!styleJsonPromise) {
    styleJsonPromise = fetch(OPENFREEMAP_LIBERTY_STYLE)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to load map style (${response.status})`);
        }
        return response.json();
      })
      .catch((error) => {
        styleJsonPromise = null;
        throw error;
      });
  }

  return styleJsonPromise;
}

/** Start MapLibre and the basemap JSON while the map component is still loading. */
export function prefetchMapAssets() {
  if (typeof window === "undefined") return;
  void loadMaplibre();
  void loadOpenFreeMapStyleJson();
}
