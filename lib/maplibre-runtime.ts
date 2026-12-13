export type MaplibreModule = typeof import("maplibre-gl");

let maplibrePromise: Promise<MaplibreModule> | null = null;

export function loadMaplibre(): Promise<MaplibreModule> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("MapLibre can only load in the browser"));
  }

  if (!maplibrePromise) {
    const origin = window.location.origin;
    maplibrePromise = import(
      /* webpackIgnore: true */
      `${origin}/maplibre-gl.mjs`
    ).then((module) => {
      const maplibre = module as MaplibreModule;
      maplibre.setWorkerUrl(`${origin}/maplibre-gl-worker.mjs`);
      return maplibre;
    });
  }

  return maplibrePromise;
}
