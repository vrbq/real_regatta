import React, { useEffect, useRef } from "react";
import maplibregl, { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { feature, mesh } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import countries50m from "world-atlas/countries-50m.json";
import type { Boat, Checkpoint, ProjectionPoint, ScheduledOrder, TrackPoint } from "../types";

interface NauticalMapProps {
  center?: [number, number];
  zoom?: number;
  checkpoints: Checkpoint[];
  nextCheckpointIdx?: number;
  fleet: Boat[];
  myBoatId: number | null;
  myTrack: TrackPoint[];
  projection: ProjectionPoint[];
  orders: ScheduledOrder[];
  pickingWaypoint: boolean;
  onMapClick?: (lat: number, lon: number) => void;
  onMapReady?: (map: MapLibreMap) => void;
}

const EMPTY_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function buildGraticule(): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (let lon = -180; lon <= 180; lon += 10) {
    features.push({
      type: "Feature",
      properties: { major: lon === 0 },
      geometry: {
        type: "LineString",
        coordinates: [
          [lon, -80],
          [lon, 80],
        ],
      },
    });
  }
  for (let lat = -70; lat <= 70; lat += 10) {
    const coords: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 10) {
      coords.push([lon, lat]);
    }
    features.push({
      type: "Feature",
      properties: { major: lat === 0 },
      geometry: {
        type: "LineString",
        coordinates: coords,
      },
    });
  }
  return { type: "FeatureCollection", features };
}

function buildWorldBasemapData() {
  const topo = countries50m as unknown as Topology<{
    land: GeometryCollection;
    countries: GeometryCollection;
  }>;
  const landGeo = feature(topo, topo.objects.land) as unknown as GeoJSON.GeoJSON;
  const bordersGeo = mesh(
    topo,
    topo.objects.countries,
    (a, b) => a !== b
  ) as unknown as GeoJSON.GeoJSON;
  return { landGeo, bordersGeo, graticuleGeo: buildGraticule() };
}

const WORLD_DATA = buildWorldBasemapData();

const NAUTICAL_VECTOR_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  name: "Offshore 2D Nautical Dark (Self-Hosted)",
  sources: {
    graticule: {
      type: "geojson",
      data: WORLD_DATA.graticuleGeo,
    },
    "world-land": {
      type: "geojson",
      data: WORLD_DATA.landGeo,
    },
    "world-borders": {
      type: "geojson",
      data: WORLD_DATA.bordersGeo,
    },
  },
  layers: [
    {
      id: "ocean-background",
      type: "background",
      paint: { "background-color": "#071b34" },
    },
    {
      id: "graticule-lines",
      type: "line",
      source: "graticule",
      paint: {
        "line-color": ["case", ["get", "major"], "#1e4976", "#0e2d52"],
        "line-width": ["case", ["get", "major"], 1.1, 0.7],
        "line-opacity": 0.7,
      },
    },
    {
      id: "coastal-shelf-glow",
      type: "line",
      source: "world-land",
      paint: {
        "line-color": "#0ea5e9",
        "line-width": 7,
        "line-blur": 5,
        "line-opacity": 0.16,
      },
    },
    {
      id: "land-fill",
      type: "fill",
      source: "world-land",
      paint: {
        "fill-color": "#1a2b3c",
      },
    },
    {
      id: "country-borders",
      type: "line",
      source: "world-borders",
      paint: {
        "line-color": "#28405a",
        "line-width": 0.75,
        "line-opacity": 0.7,
      },
    },
    {
      id: "coastline-stroke",
      type: "line",
      source: "world-land",
      paint: {
        "line-color": "#4f83b3",
        "line-width": 1.25,
        "line-opacity": 0.9,
      },
    },
  ],
};

function createBoatArrowImage(color: string, stroke: string): HTMLCanvasElement {
  const size = 40;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.translate(size / 2, size / 2);
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(10, 12);
  ctx.lineTo(0, 6);
  ctx.lineTo(-10, 12);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  return c;
}

function createGateBadgeImage(
  label: string,
  bg: string,
  border: string,
  textColor: string,
  size = 44
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const r = size / 2 - 4;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = `bold ${label.length > 2 ? 13 : 16}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, size / 2, size / 2 + 1);
  return c;
}

export const NauticalMap: React.FC<NauticalMapProps> = ({
  center = [-4.5, 48.5],
  zoom = 6,
  checkpoints,
  nextCheckpointIdx = 0,
  fleet,
  myBoatId,
  myTrack,
  projection,
  orders,
  pickingWaypoint,
  onMapClick,
  onMapReady,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const loadedRef = useRef(false);
  const pickingRef = useRef(pickingWaypoint);
  const onClickRef = useRef(onMapClick);
  pickingRef.current = pickingWaypoint;
  onClickRef.current = onMapClick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: NAUTICAL_VECTOR_STYLE,
      center,
      zoom,
      attributionControl: { compact: true },
    });

    if (window.innerWidth >= 768) {
      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "top-right");
      map.addControl(new maplibregl.ScaleControl({ unit: "nautical" }), "bottom-left");
    }

    map.on("load", () => {
      const meCanvas = createBoatArrowImage("#22d3ee", "#ffffff");
      const otherCanvas = createBoatArrowImage("#f59e0b", "#0f172a");
      map.addImage("boat-me", meCanvas.getContext("2d")!.getImageData(0, 0, 40, 40));
      map.addImage("boat-other", otherCanvas.getContext("2d")!.getImageData(0, 0, 40, 40));

      // Pre-register numbered gate badges (1..10) for next1 (gold), next2 (cyan), future (slate), passed (check), finish (flag)
      const states: { key: string; bg: string; border: string; text: string }[] = [
        { key: "next1", bg: "#fbbf24", border: "#ffffff", text: "#050d1a" },
        { key: "next2", bg: "#0ea5e9", border: "#e0f2fe", text: "#ffffff" },
        { key: "future", bg: "#1e293b", border: "#64748b", text: "#cbd5e1" },
      ];
      for (let n = 1; n <= 10; n++) {
        for (const st of states) {
          const cv = createGateBadgeImage(String(n), st.bg, st.border, st.text);
          map.addImage(`gate-${st.key}-${n}`, cv.getContext("2d")!.getImageData(0, 0, 44, 44));
        }
      }
      const passedCv = createGateBadgeImage("✓", "#064e3b", "#34d399", "#6ee7b7");
      map.addImage("gate-passed", passedCv.getContext("2d")!.getImageData(0, 0, 44, 44));
      const finNextCv = createGateBadgeImage("🏁", "#10b981", "#ffffff", "#050d1a", 48);
      map.addImage("gate-finish-active", finNextCv.getContext("2d")!.getImageData(0, 0, 48, 48));
      const finCv = createGateBadgeImage("🏁", "#065f46", "#34d399", "#ffffff", 44);
      map.addImage("gate-finish", finCv.getContext("2d")!.getImageData(0, 0, 44, 44));

      map.addSource("course-gates", { type: "geojson", data: EMPTY_FC });
      map.addSource("course-marks", { type: "geojson", data: EMPTY_FC });
      map.addSource("my-track", { type: "geojson", data: EMPTY_FC });
      map.addSource("my-projection", { type: "geojson", data: EMPTY_FC });
      map.addSource("order-waypoints", { type: "geojson", data: EMPTY_FC });
      map.addSource("fleet-boats", { type: "geojson", data: EMPTY_FC });

      map.addLayer({
        id: "course-gates-layer",
        type: "line",
        source: "course-gates",
        paint: {
          "line-color": [
            "match",
            ["get", "role"],
            "finish",
            "#34d399",
            "next1",
            "#fbbf24",
            "next2",
            "#38bdf8",
            "passed",
            "#334155",
            "#64748b",
          ],
          "line-width": [
            "match",
            ["get", "role"],
            "next1",
            4,
            "finish",
            4,
            "next2",
            3,
            2,
          ],
          "line-opacity": [
            "match",
            ["get", "role"],
            "passed",
            0.35,
            0.95,
          ],
          "line-dasharray": [2, 1.5],
        },
      });

      map.addLayer({
        id: "course-marks-layer",
        type: "symbol",
        source: "course-marks",
        layout: {
          "icon-image": ["get", "icon"],
          "icon-size": 0.72,
          "icon-allow-overlap": true,
        },
      });

      map.addLayer({
        id: "my-track-layer",
        type: "line",
        source: "my-track",
        paint: {
          "line-color": "#38bdf8",
          "line-width": 2.5,
          "line-opacity": 0.85,
        },
      });

      map.addLayer({
        id: "my-projection-layer",
        type: "line",
        source: "my-projection",
        paint: {
          "line-color": "#f59e0b",
          "line-width": 2.5,
          "line-dasharray": [3, 2],
          "line-opacity": 0.9,
        },
      });

      map.addLayer({
        id: "order-waypoints-layer",
        type: "circle",
        source: "order-waypoints",
        paint: {
          "circle-radius": 6,
          "circle-color": "#fb923c",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.5,
        },
      });

      map.addLayer({
        id: "fleet-boats-layer",
        type: "symbol",
        source: "fleet-boats",
        layout: {
          "icon-image": ["case", ["get", "isMe"], "boat-me", "boat-other"],
          "icon-size": ["case", ["get", "isMe"], 0.85, 0.65],
          "icon-rotate": ["get", "heading"],
          "icon-rotation-alignment": "map",
          "icon-allow-overlap": true,
        },
      });

      loadedRef.current = true;
      onMapReady?.(map);
    });

    map.on("click", (e) => {
      if (pickingRef.current && onClickRef.current) {
        onClickRef.current(e.lngLat.lat, e.lngLat.lng);
      }
    });

    const handleResize = () => {
      window.setTimeout(() => map.resize(), 120);
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    mapRef.current = map;
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
      loadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickingWaypoint ? "crosshair" : "";
  }, [pickingWaypoint]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    const gatesSrc = map.getSource("course-gates") as GeoJSONSource | undefined;
    const marksSrc = map.getSource("course-marks") as GeoJSONSource | undefined;
    if (gatesSrc && marksSrc) {
      const gateFeatures: GeoJSON.Feature[] = [];
      const markFeatures: GeoJSON.Feature[] = [];
      checkpoints.forEach((cp, idx) => {
        const isLast = idx === checkpoints.length - 1 || cp.type === "finish";
        const isPassed = idx < nextCheckpointIdx;
        const isNext1 = idx === nextCheckpointIdx;
        const isNext2 = idx === nextCheckpointIdx + 1;

        const role = isPassed
          ? "passed"
          : isLast
            ? "finish"
            : isNext1
              ? "next1"
              : isNext2
                ? "next2"
                : "future";

        const num = Math.min(10, idx + 1);
        const icon = isPassed
          ? "gate-passed"
          : isLast
            ? isNext1
              ? "gate-finish-active"
              : "gate-finish"
            : `gate-${role}-${num}`;

        markFeatures.push({
          type: "Feature",
          properties: { name: cp.name, type: cp.type, role, icon },
          geometry: { type: "Point", coordinates: [cp.lon, cp.lat] },
        });
        if (cp.line && cp.line.length === 2) {
          gateFeatures.push({
            type: "Feature",
            properties: { name: cp.name, type: cp.type, role },
            geometry: { type: "LineString", coordinates: cp.line },
          });
        }
      });
      gatesSrc.setData({ type: "FeatureCollection", features: gateFeatures });
      marksSrc.setData({ type: "FeatureCollection", features: markFeatures });
    }

    const trackSrc = map.getSource("my-track") as GeoJSONSource | undefined;
    if (trackSrc) {
      const coords = myTrack.map((p) => [p.lon, p.lat]);
      trackSrc.setData(
        coords.length >= 2
          ? {
              type: "FeatureCollection",
              features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } }],
            }
          : EMPTY_FC
      );
    }

    const projSrc = map.getSource("my-projection") as GeoJSONSource | undefined;
    if (projSrc) {
      const coords = projection.map((p) => [p.lon, p.lat]);
      projSrc.setData(
        coords.length >= 2
          ? {
              type: "FeatureCollection",
              features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } }],
            }
          : EMPTY_FC
      );
    }

    const wpSrc = map.getSource("order-waypoints") as GeoJSONSource | undefined;
    if (wpSrc) {
      const wpFeatures: GeoJSON.Feature[] = orders
        .filter((o) => !o.executed && o.order_type === "WAYPOINT" && o.waypoint_lat != null && o.waypoint_lon != null)
        .map((o) => ({
          type: "Feature",
          properties: { id: o.id, mode: o.mode, target: o.target_value },
          geometry: { type: "Point", coordinates: [o.waypoint_lon!, o.waypoint_lat!] },
        }));
      wpSrc.setData({ type: "FeatureCollection", features: wpFeatures });
    }

    const fleetSrc = map.getSource("fleet-boats") as GeoJSONSource | undefined;
    if (fleetSrc) {
      const boatFeatures: GeoJSON.Feature[] = fleet.map((b) => ({
        type: "Feature",
        properties: {
          id: b.id,
          name: b.name,
          heading: b.heading,
          isMe: b.id === myBoatId,
        },
        geometry: { type: "Point", coordinates: [b.lon, b.lat] },
      }));
      fleetSrc.setData({ type: "FeatureCollection", features: boatFeatures });
    }
  }, [checkpoints, nextCheckpointIdx, fleet, myBoatId, myTrack, projection, orders]);

  return <div ref={containerRef} className="h-full w-full" />;
};
