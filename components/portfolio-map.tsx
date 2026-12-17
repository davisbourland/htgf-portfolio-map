"use client";

import type { ExpressionSpecification, GeoJSONSource, Map as MaplibreMap, StyleSpecification } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  PortfolioMapPopup,
  PortfolioMapStackPopup,
} from "@/components/portfolio-map-popup";
import {
  geoFeaturesFromCompanies,
  groupMapPinsByLocation,
  parseMemberIds,
  stackedPinToFeature,
  type MapPinStack,
} from "@/lib/map-pin-stacks";
import { loadOpenFreeMapStyleJson } from "@/lib/map-assets";
import { loadMaplibre } from "@/lib/maplibre-runtime";
import { readMapViewForQuery, writeBrowseMapViewState } from "@/lib/map-view-state";
import {
  COMPANY_STATUSES,
  STATUS_COLORS,
  type CompanyStatus,
  type MapCompany,
  type MapRegion,
} from "@/lib/portfolio";
import "maplibre-gl/dist/maplibre-gl.css";

const GERMANY_CENTER: [number, number] = [10.4515, 51.1657];
const EUROPE_CENTER: [number, number] = [4.5, 47];
const US_CENTER: [number, number] = [-108.6, 38.7];
const GERMANY_BOUNDS: [[number, number], [number, number]] = [
  [5.8663, 47.2701],
  [15.0419, 55.0583],
];
// Northern edge is southern Sweden. Chipmetrics in Joensuu stays north of the frame.
const EUROPE_BOUNDS: [[number, number], [number, number]] = [
  [-11.5, 36.5],
  [20.5, 57.4],
];
// Western half through Texas. Houston is the easternmost company.
const US_BOUNDS: [[number, number], [number, number]] = [
  [-125.2, 27.2],
  [-92, 50.2],
];

function boundsKind(views: MapRegion[]): "germany" | "europe" | "us" {
  if (views.includes("us")) return "us";
  if (views.includes("europe")) return "europe";
  return "germany";
}

function viewCenter(views: MapRegion[]): [number, number] {
  const kind = boundsKind(views);
  if (kind === "europe") return EUROPE_CENTER;
  if (kind === "us") return US_CENTER;
  return GERMANY_CENTER;
}

function viewZoom(views: MapRegion[]) {
  const kind = boundsKind(views);
  if (kind === "europe") return 4.6;
  if (kind === "us") return 4.4;
  return 5;
}

function viewBounds(views: MapRegion[]): [[number, number], [number, number]] {
  const kind = boundsKind(views);
  if (kind === "europe") return EUROPE_BOUNDS;
  if (kind === "us") return US_BOUNDS;
  return GERMANY_BOUNDS;
}

function isCompactMap() {
  return window.matchMedia("(max-width: 1023px)").matches;
}

function overviewMaxZoom(views: MapRegion[]) {
  const kind = boundsKind(views);
  if (isCompactMap()) return kind === "germany" ? 5.2 : 5.4;
  return 6;
}

function overviewFit(views: MapRegion[]) {
  return {
    padding: isCompactMap() ? { top: 64, right: 16, bottom: 120, left: 16 } : 24,
    maxZoom: overviewMaxZoom(views),
    duration: 0,
  };
}

function isOverviewQuery(geoQuery: string) {
  if (!geoQuery) return true;
  const params = new URLSearchParams(geoQuery.replace(/^\?/, ""));
  for (const key of params.keys()) {
    if (key !== "area" && key !== "region") return false;
  }
  return true;
}

function restoredZoomIsTooClose(zoom: number, views: MapRegion[]) {
  return isCompactMap() && zoom > overviewMaxZoom(views) + 0.4;
}
const SOURCE_ID = "companies";
const LAYER_ID = "companies-circles";
const HOVER_HALO_LAYER_ID = "companies-hover-halo";
const HOVER_LAYER_ID = "companies-hover";
const SELECTED_LAYER_ID = "companies-selected";
const NO_PIN_FILTER: ExpressionSpecification = ["==", ["to-string", ["get", "id"]], ""];

const PIN_RADIUS: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  1,
  6,
  5,
  4,
  8,
  6,
  11,
  8,
  14,
  11,
];

const SELECTED_PIN_RADIUS: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  1,
  9,
  5,
  6,
  8,
  9,
  11,
  11,
  14,
  15,
];

const PIN_STROKE_WIDTH: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  5,
  1,
  14,
  2,
];

/** A little larger than the resting pin, still smaller than a selected pin. */
const HOVER_PIN_RADIUS: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  1,
  8,
  5,
  6,
  8,
  8,
  11,
  11,
  14,
  14,
];

const HOVER_HALO_RADIUS: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  1,
  12,
  5,
  10,
  8,
  13,
  11,
  16,
  14,
  19,
];

/**
 * Google Maps colors, pulled back to pastel so the status pins stay clearer
 * than the ground. Shaded relief stays off.
 */
const GOOGLE_PASTEL = {
  background: "#f4f1ea",
  park: "#c3e4b0",
  parkOutline: "#a8d48f",
  grass: "#d2ebc0",
  wood: "#b5dba6",
  pitch: "#c9e6b4",
  cemetery: "#d8ead0",
  sand: "#f6edd0",
  residential: "hsla(40, 28%, 96%, 0.6)",
  water: "#aed8f7",
  waterway: "#96c9f2",
  building: "#f6f3ee",
  buildingOutline: "#e0d9cc",
  roadFill: "#ffffff",
  roadMinorCasing: "#e4ddd2",
  roadMajorFill: "#ffe9a8",
  roadMajorCasing: "#f3d48a",
  motorwayFill: "#f6c96a",
  motorwayCasing: "#e8b15a",
  path: "#ffffff",
} as const;

type MapStyleJson = {
  layers?: Array<{
    id: string;
    type: string;
    minzoom?: number;
    maxzoom?: number;
    paint?: Record<string, unknown>;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
};

function paintLayer(
  layer: NonNullable<MapStyleJson["layers"]>[number],
  props: Record<string, string | number>,
) {
  layer.paint = { ...(layer.paint ?? {}), ...props };
}

let transformedStylePromise: Promise<StyleSpecification> | null = null;

async function buildFlatMapStyle(): Promise<StyleSpecification> {
  const style = structuredClone(await loadOpenFreeMapStyleJson()) as MapStyleJson;
  style.layers = (style.layers ?? [])
    .filter(
      (layer) =>
        layer.type !== "fill-extrusion" &&
        layer.id !== "building-3d" &&
        layer.id !== "natural_earth",
    )
    .map((layer) => {
      const id = layer.id;
      if (id === "building") {
        const { maxzoom: _maxzoom, ...rest } = layer;
        void _maxzoom;
        paintLayer(rest, {
          "fill-color": GOOGLE_PASTEL.building,
          "fill-outline-color": GOOGLE_PASTEL.buildingOutline,
        });
        return { ...rest, minzoom: layer.minzoom ?? 13 };
      }
      if (id === "background") paintLayer(layer, { "background-color": GOOGLE_PASTEL.background });
      else if (id === "park") {
        paintLayer(layer, {
          "fill-color": GOOGLE_PASTEL.park,
          "fill-opacity": 0.9,
          "fill-outline-color": GOOGLE_PASTEL.parkOutline,
        });
      } else if (id === "park_outline") paintLayer(layer, { "line-color": GOOGLE_PASTEL.parkOutline });
      else if (id === "landcover_grass") {
        paintLayer(layer, { "fill-color": GOOGLE_PASTEL.grass, "fill-opacity": 0.7 });
      } else if (id === "landcover_wood") {
        paintLayer(layer, { "fill-color": GOOGLE_PASTEL.wood, "fill-opacity": 0.65 });
      } else if (id === "landcover_sand") paintLayer(layer, { "fill-color": GOOGLE_PASTEL.sand, "fill-opacity": 0.7 });
      else if (id === "landcover_wetland") {
        const paint = { ...(layer.paint ?? {}) };
        delete paint["fill-pattern"];
        layer.paint = { ...paint, "fill-color": GOOGLE_PASTEL.grass, "fill-opacity": 0.45 };
      } else if (id === "landuse_pitch" || id === "landuse_track") {
        paintLayer(layer, { "fill-color": GOOGLE_PASTEL.pitch });
      } else if (id === "landuse_cemetery") paintLayer(layer, { "fill-color": GOOGLE_PASTEL.cemetery });
      else if (id === "landuse_residential") paintLayer(layer, { "fill-color": GOOGLE_PASTEL.residential });
      else if (id === "water") paintLayer(layer, { "fill-color": GOOGLE_PASTEL.water });
      else if (layer.type === "line" && id.startsWith("waterway")) {
        paintLayer(layer, { "line-color": GOOGLE_PASTEL.waterway });
      } else if (layer.type === "line" && (/^(road|tunnel|bridge)_(minor|service_track|street)$/.test(id) || id === "bridge_street" || id === "tunnel_minor")) {
        paintLayer(layer, { "line-color": GOOGLE_PASTEL.roadFill });
      } else if (layer.type === "line" && (/^(road|tunnel|bridge)_(minor|service_track|street)_casing$/.test(id) || id === "bridge_path_pedestrian_casing")) {
        paintLayer(layer, { "line-color": GOOGLE_PASTEL.roadMinorCasing });
      } else if (layer.type === "line" && /^(road|tunnel|bridge)_(secondary_tertiary|trunk_primary|link)$/.test(id)) {
        paintLayer(layer, { "line-color": GOOGLE_PASTEL.roadMajorFill });
      } else if (layer.type === "line" && /^(road|tunnel|bridge)_(secondary_tertiary|trunk_primary|link)_casing$/.test(id)) {
        paintLayer(layer, { "line-color": GOOGLE_PASTEL.roadMajorCasing });
      } else if (layer.type === "line" && /^(road|tunnel|bridge)_motorway(_link)?$/.test(id)) {
        paintLayer(layer, { "line-color": GOOGLE_PASTEL.motorwayFill });
      } else if (layer.type === "line" && /^(road|tunnel|bridge)_motorway(_link)?_casing$/.test(id)) {
        paintLayer(layer, { "line-color": GOOGLE_PASTEL.motorwayCasing });
      } else if (layer.type === "line" && (id === "road_path_pedestrian" || id === "bridge_path_pedestrian" || id === "tunnel_path_pedestrian")) {
        paintLayer(layer, { "line-color": GOOGLE_PASTEL.path });
      }
      return layer;
    });
  return style as StyleSpecification;
}

async function loadFlatMapStyle(): Promise<StyleSpecification> {
  if (!transformedStylePromise) {
    transformedStylePromise = buildFlatMapStyle().catch((error) => {
      transformedStylePromise = null;
      throw error;
    });
  }
  return structuredClone(await transformedStylePromise);
}

function statusColorExpression(kind: "map" | "selected"): ExpressionSpecification {
  return [
    "match",
    ["get", "status"],
    "active",
    STATUS_COLORS.active[kind === "map" ? "map" : "selected"],
    "exited",
    STATUS_COLORS.exited[kind === "map" ? "map" : "selected"],
    "ipo",
    STATUS_COLORS.ipo[kind === "map" ? "map" : "selected"],
    STATUS_COLORS.active[kind === "map" ? "map" : "selected"],
  ];
}

const PIN_COLOR = statusColorExpression("map");
const SELECTED_PIN_COLOR = statusColorExpression("selected");

function toFeatureCollection(pins: MapPinStack[]) {
  return { type: "FeatureCollection" as const, features: pins.map(stackedPinToFeature) };
}

export function PortfolioMap({
  geoQuery,
  companies,
  statusLabels,
  viewProfileLabel,
  mapsLabel,
  selectedId,
  hoveredId = null,
  onSelect,
  emptyMessage,
  companyCount,
  pinCountLabel,
  chooseLabel,
  loadingLabel,
  fitOverviewToken = 0,
  views,
}: {
  geoQuery: string;
  companies: MapCompany[];
  statusLabels: Record<CompanyStatus, string>;
  viewProfileLabel: string;
  mapsLabel?: string;
  selectedId: string | null;
  /** Desktop list hover. Lifts that pin without moving the map. */
  hoveredId?: string | null;
  onSelect: (id: string | null) => void;
  emptyMessage: string;
  companyCount: number;
  pinCountLabel: (count: number) => string;
  chooseLabel: string;
  loadingLabel: string;
  fitOverviewToken?: number;
  views: MapRegion[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const onSelectRef = useRef(onSelect);
  const layersReadyRef = useRef(false);
  const selectedIdRef = useRef(selectedId);
  const geoQueryRef = useRef(geoQuery);
  const viewsRef = useRef(views);
  viewsRef.current = views;
  const initialRestoredView = readMapViewForQuery(geoQuery);
  const restoredViewRef = useRef(initialRestoredView);
  const skipNextFlyToRef = useRef(
    Boolean(initialRestoredView?.selectedId || initialRestoredView?.pickerStackId),
  );
  const fittedGeoQueryRef = useRef<string | null>(null);
  const fittedViewsRef = useRef<string | null>(null);
  const didHydratePopupRef = useRef(false);
  const pinClickRef = useRef(false);

  const [containerReady, setContainerReady] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);
  const [popupPosition, setPopupPosition] = useState<{ x: number; y: number } | null>(null);
  const [pickerStackId, setPickerStackId] = useState<string | null>(
    () => initialRestoredView?.pickerStackId ?? null,
  );
  const pickerStackIdRef = useRef<string | null>(initialRestoredView?.pickerStackId ?? null);

  const features = useMemo(() => geoFeaturesFromCompanies(companies), [companies]);
  const stackedPins = useMemo(() => groupMapPinsByLocation(features), [features]);
  const pinCount = stackedPins.length;
  const hasPins = pinCount > 0;
  const companiesById = useMemo(
    () => new Map(companies.map((company) => [company.id, company])),
    [companies],
  );
  const stackById = useMemo(
    () => new Map(stackedPins.map((pin) => [pin.id, pin])),
    [stackedPins],
  );
  const stackByMemberId = useMemo(() => {
    const map = new Map<string, MapPinStack>();
    for (const pin of stackedPins) {
      for (const member of pin.members) map.set(member.properties.id, pin);
    }
    return map;
  }, [stackedPins]);

  const pickerStack = pickerStackId ? stackById.get(pickerStackId) ?? null : null;
  const popupCompany = !pickerStack && selectedId ? companiesById.get(selectedId) ?? null : null;
  const pickerMembers = pickerStack
    ? pickerStack.members
        .map((feature) => companiesById.get(feature.properties.id))
        .filter((company): company is MapCompany => Boolean(company))
    : [];

  useEffect(() => {
    pickerStackIdRef.current = pickerStackId;
  }, [pickerStackId]);

  if (selectedId) {
    if (pickerStackId) setPickerStackId(null);
  } else if (pickerStackId && !stackById.has(pickerStackId)) {
    const nextPickerId = stackByMemberId.get(pickerStackId)?.id ?? null;
    if (nextPickerId !== pickerStackId) setPickerStackId(nextPickerId);
  }

  useEffect(() => {
    onSelectRef.current = onSelect;
    selectedIdRef.current = selectedId;
    geoQueryRef.current = geoQuery;
  }, [geoQuery, onSelect, selectedId]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let lastWidth = 0;
    let lastHeight = 0;
    const updateReadyState = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width > 0 && height > 0) setContainerReady(true);
      const map = mapRef.current;
      map?.resize();
      // Only re-frame when the layout crosses the desktop breakpoint. A short
      // height dip (filter UI, footer, etc.) that then recovers used to look
      // like a map flicker after refresh.
      const crossed = lastWidth > 0 && (lastWidth < 1024) !== (width < 1024);
      if (
        map &&
        crossed &&
        !selectedIdRef.current &&
        !pickerStackIdRef.current &&
        isOverviewQuery(geoQueryRef.current)
      ) {
        map.fitBounds(viewBounds(viewsRef.current), overviewFit(viewsRef.current));
      }
      lastWidth = width;
      lastHeight = height;
    };
    updateReadyState();
    const observer = new ResizeObserver(updateReadyState);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!containerReady || !containerRef.current) return;
    let cancelled = false;
    let map: MaplibreMap | null = null;
    setMapLoading(true);
    setMapError(null);
    setMapReady(false);
    layersReadyRef.current = false;

    void Promise.all([loadMaplibre(), loadFlatMapStyle()])
      .then(([maplibre, style]) => {
        if (cancelled || !containerRef.current) return;
        const restored = restoredViewRef.current;
        const keepRestoredCamera = Boolean(
          restored &&
            (restored.selectedId || restored.pickerStackId) &&
            !restoredZoomIsTooClose(restored.zoom, viewsRef.current),
        );
        map = new maplibre.Map({
          container: containerRef.current,
          style,
          center: keepRestoredCamera && restored ? restored.center : viewCenter(viewsRef.current),
          zoom: keepRestoredCamera && restored ? restored.zoom : viewZoom(viewsRef.current),
          maxPitch: 0,
          pitchWithRotate: false,
          dragRotate: false,
          touchPitch: false,
          fadeDuration: 0,
          validateStyle: false,
        });
        map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
        const persistView = () => {
          if (!map) return;
          const center = map.getCenter();
          writeBrowseMapViewState({
            center: [center.lng, center.lat],
            zoom: map.getZoom(),
            geoQuery: geoQueryRef.current,
            selectedId: selectedIdRef.current,
            pickerStackId: pickerStackIdRef.current,
          });
        };
        map.on("load", () => {
          if (cancelled || !map) return;
          const liveMap = map;
          requestAnimationFrame(() => {
            if (cancelled) return;
            liveMap.resize();
            const saved = restoredViewRef.current;
            const skipFit = Boolean(saved && (saved.selectedId || saved.pickerStackId));
            if (!skipFit && isOverviewQuery(geoQueryRef.current)) {
              liveMap.fitBounds(viewBounds(viewsRef.current), overviewFit(viewsRef.current));
            }
            setMapReady(true);
            setMapLoading(false);
          });
        });
        map.on("moveend", persistView);
        mapRef.current = map;
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setMapLoading(false);
          setMapError(error instanceof Error ? error.message : "Map failed to initialize");
        }
      });

    return () => {
      cancelled = true;
      layersReadyRef.current = false;
      setMapReady(false);
      setMapLoading(true);
      map?.remove();
      mapRef.current = null;
    };
  }, [containerReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!hasPins) {
      const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
      source?.setData(toFeatureCollection([]));
      return;
    }

    if (!map.getSource(SOURCE_ID)) {
      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: toFeatureCollection(stackedPins),
        promoteId: "id",
      });
      map.addLayer({
        id: LAYER_ID,
        type: "circle",
        source: SOURCE_ID,
        paint: {
          "circle-color": PIN_COLOR,
          "circle-radius": PIN_RADIUS,
          "circle-stroke-width": PIN_STROKE_WIDTH,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-opacity": 0.95,
        },
      });
      map.addLayer({
        id: HOVER_HALO_LAYER_ID,
        type: "circle",
        source: SOURCE_ID,
        filter: NO_PIN_FILTER,
        paint: {
          "circle-color": PIN_COLOR,
          "circle-opacity": 0.28,
          "circle-radius": HOVER_HALO_RADIUS,
        },
      });
      map.addLayer({
        id: HOVER_LAYER_ID,
        type: "circle",
        source: SOURCE_ID,
        filter: NO_PIN_FILTER,
        paint: {
          "circle-color": PIN_COLOR,
          "circle-radius": HOVER_PIN_RADIUS,
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#ffffff",
          "circle-translate": [0, -5],
          "circle-translate-anchor": "viewport",
        },
      });
      map.addLayer({
        id: SELECTED_LAYER_ID,
        type: "circle",
        source: SOURCE_ID,
        filter: NO_PIN_FILTER,
        paint: {
          "circle-color": SELECTED_PIN_COLOR,
          "circle-radius": SELECTED_PIN_RADIUS,
          "circle-stroke-width": 3,
          "circle-stroke-color": "#ffffff",
        },
      });
      for (const layerId of [LAYER_ID, HOVER_LAYER_ID, SELECTED_LAYER_ID]) {
        map.on("mouseenter", layerId, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layerId, () => {
          map.getCanvas().style.cursor = "";
        });
        map.on("click", layerId, (event) => {
          pinClickRef.current = true;
          const feature = event.features?.[0];
          const rawId = feature?.properties?.id ?? feature?.id;
          const memberIds = parseMemberIds(feature?.properties?.memberIds);
          if (memberIds.length > 1) {
            setPickerStackId(String(rawId ?? memberIds[0]));
            onSelectRef.current(null);
            return;
          }
          setPickerStackId(null);
          if (rawId != null) onSelectRef.current(String(memberIds[0] ?? rawId));
        });
      }
      layersReadyRef.current = true;
    } else {
      (map.getSource(SOURCE_ID) as GeoJSONSource).setData(toFeatureCollection(stackedPins));
    }

    const restored = restoredViewRef.current;
    const shouldRestoreCamera = Boolean(
      restored &&
        restored.geoQuery === geoQuery &&
        (restored.selectedId || restored.pickerStackId) &&
        !restoredZoomIsTooClose(restored.zoom, viewsRef.current),
    );
    const viewsKey = viewsRef.current.join(",");
    if (shouldRestoreCamera && restored) {
      map.jumpTo({ center: restored.center, zoom: restored.zoom });
      restoredViewRef.current = null;
      fittedGeoQueryRef.current = geoQuery;
      fittedViewsRef.current = viewsKey;
    } else if (fittedViewsRef.current !== viewsKey) {
      // Attribute filters only swap the pins. Refitting here reloads every tile
      // and flashes the whole map.
      map.fitBounds(viewBounds(viewsRef.current), overviewFit(viewsRef.current));
      restoredViewRef.current = null;
      fittedGeoQueryRef.current = geoQuery;
      fittedViewsRef.current = viewsKey;
    }
  }, [stackedPins, geoQuery, hasPins, mapReady]);

  useEffect(() => {
    if (!fitOverviewToken) return;
    const map = mapRef.current;
    if (!map || !mapReady || !hasPins) return;
    void loadMaplibre().then((maplibre) => {
      const bounds = new maplibre.LngLatBounds();
      for (const pin of stackedPins) bounds.extend(pin.coordinates);
      const compact = isCompactMap();
      map.fitBounds(bounds, {
        padding: compact
          ? { top: 72, right: 24, bottom: 140, left: 24 }
          : { top: 48, right: 48, bottom: 48, left: 48 },
        maxZoom: compact ? 11 : 14,
        duration: 700,
      });
    });
  }, [stackedPins, fitOverviewToken, hasPins, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    function handleMapBackgroundClick() {
      if (pinClickRef.current) {
        pinClickRef.current = false;
        return;
      }
      if (!layersReadyRef.current) return;
      if (!selectedIdRef.current && !pickerStackIdRef.current) return;
      setPickerStackId(null);
      onSelectRef.current(null);
    }
    map.on("click", handleMapBackgroundClick);
    return () => {
      map.off("click", handleMapBackgroundClick);
    };
  }, [mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !layersReadyRef.current) return;
    if (!map.getLayer(HOVER_LAYER_ID) || !map.getLayer(HOVER_HALO_LAYER_ID)) return;
    const hoverStackId = hoveredId ? stackByMemberId.get(hoveredId)?.id ?? "" : "";
    const selectedStackId = pickerStackId
      ? pickerStackId
      : selectedId
        ? stackByMemberId.get(selectedId)?.id ?? ""
        : "";
    const liftId = hoverStackId && hoverStackId !== selectedStackId ? hoverStackId : "";
    const filter: ExpressionSpecification = ["==", ["to-string", ["get", "id"]], liftId];
    map.setFilter(HOVER_LAYER_ID, filter);
    map.setFilter(HOVER_HALO_LAYER_ID, filter);
    map.setFilter(LAYER_ID, liftId ? ["!=", ["to-string", ["get", "id"]], liftId] : null);
  }, [hoveredId, mapReady, pickerStackId, selectedId, stackByMemberId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !layersReadyRef.current) return;
    const highlightId =
      pickerStackId ??
      (selectedId ? stackByMemberId.get(selectedId)?.id ?? selectedId : "") ??
      "";
    map.setFilter(SELECTED_LAYER_ID, ["==", ["to-string", ["get", "id"]], highlightId]);

    const activeStack = pickerStackId
      ? stackById.get(pickerStackId)
      : selectedId
        ? stackByMemberId.get(selectedId)
        : undefined;
    const coordinates = activeStack?.coordinates;

    if (!pickerStackId && !selectedId) {
      if (!didHydratePopupRef.current) {
        didHydratePopupRef.current = true;
        const saved = readMapViewForQuery(geoQueryRef.current);
        if (saved?.pickerStackId) {
          setPickerStackId(saved.pickerStackId);
          return;
        }
        if (saved?.selectedId) return;
      }
      queueMicrotask(() => setPopupPosition(null));
      const center = map.getCenter();
      writeBrowseMapViewState({
        center: [center.lng, center.lat],
        zoom: map.getZoom(),
        geoQuery: geoQueryRef.current,
        selectedId: null,
        pickerStackId: null,
      });
      return;
    }

    didHydratePopupRef.current = true;
    if (!coordinates) {
      queueMicrotask(() => setPopupPosition(null));
      return;
    }

    const updatePopupPosition = () => {
      const point = map.project(coordinates);
      setPopupPosition({ x: point.x, y: point.y });
    };
    updatePopupPosition();
    map.on("move", updatePopupPosition);
    map.on("zoom", updatePopupPosition);
    map.on("resize", updatePopupPosition);
    if (skipNextFlyToRef.current) skipNextFlyToRef.current = false;
    else {
      map.flyTo({
        center: coordinates,
        zoom: Math.max(map.getZoom(), 11),
        duration: 700,
      });
    }
    const center = map.getCenter();
    writeBrowseMapViewState({
      center: [center.lng, center.lat],
      zoom: map.getZoom(),
      geoQuery: geoQueryRef.current,
      selectedId,
      pickerStackId,
    });
    return () => {
      map.off("move", updatePopupPosition);
      map.off("zoom", updatePopupPosition);
      map.off("resize", updatePopupPosition);
    };
  }, [mapReady, pickerStackId, selectedId, stackById, stackByMemberId]);

  const showPopup = (popupCompany || pickerMembers.length > 1) && popupPosition;

  return (
    <div className="relative h-full min-h-0 w-full max-w-full bg-[#f4f1ea]">
      <div ref={containerRef} className="htgf-map-basemap absolute inset-0" />
      {showPopup ? (
        <div
          className="absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+12px)]"
          style={{ left: popupPosition.x, top: popupPosition.y }}
        >
          <div className="relative rounded-2xl border border-brand-200 bg-white shadow-lg dark:border-white/15 dark:bg-ink">
            <button
              type="button"
              aria-label="Close"
              onClick={() => {
                setPickerStackId(null);
                onSelect(null);
              }}
              className="absolute right-1.5 top-1.5 z-10 rounded-full px-1.5 font-heading text-sm text-ink/50 hover:bg-fond hover:text-ink dark:text-fond/60 dark:hover:bg-white/10"
            >
              ×
            </button>
            {pickerMembers.length > 1 ? (
              <PortfolioMapStackPopup
                members={pickerMembers}
                chooseLabel={chooseLabel}
                onChoose={(id) => {
                  setPickerStackId(null);
                  onSelect(id);
                }}
              />
            ) : popupCompany ? (
              <PortfolioMapPopup
                company={popupCompany}
                viewProfileLabel={viewProfileLabel}
                mapsLabel={mapsLabel}
              />
            ) : null}
          </div>
          <div className="mx-auto h-2.5 w-2.5 rotate-45 border-b border-r border-brand-200 bg-white dark:border-white/15 dark:bg-ink" />
        </div>
      ) : null}
      {mapLoading ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <p className="rounded-full bg-white px-4 py-2 text-sm text-ink shadow-sm">{loadingLabel}</p>
        </div>
      ) : null}
      {mapError ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-fond/80 p-6">
          <p className="max-w-sm rounded-2xl border border-berry bg-white px-6 py-4 text-center text-sm text-ink">
            {mapError}
          </p>
        </div>
      ) : null}
      {mapReady ? (
        <div className="pointer-events-none absolute right-14 top-3 z-10 hidden rounded-full bg-white/95 px-3 py-1.5 font-heading text-xs text-ink shadow-sm lg:block dark:bg-ink/95 dark:text-fond">
          {pinCountLabel(companyCount)}
        </div>
      ) : null}
      {mapReady && hasPins ? (
        <>
          <div className="pointer-events-none absolute bottom-4 right-4 z-10 hidden flex-col gap-1.5 rounded-2xl bg-white/95 px-3 py-2.5 text-xs text-ink shadow-sm lg:flex dark:bg-ink/95 dark:text-fond">
            {COMPANY_STATUSES.map((status) => (
              <span key={status} className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: STATUS_COLORS[status].map }}
                  aria-hidden
                />
                {statusLabels[status]}
              </span>
            ))}
          </div>
        </>
      ) : null}
      {mapReady && !hasPins ? (
        <div className="pointer-events-none absolute bottom-24 left-4 z-10 max-w-xs rounded-2xl border border-brand-200 bg-white/95 px-4 py-3 text-sm text-ink lg:bottom-4 dark:border-white/15 dark:bg-ink/95 dark:text-fond">
          {emptyMessage}
        </div>
      ) : null}
    </div>
  );
}
