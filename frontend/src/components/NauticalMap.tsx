import React, { useEffect, useRef } from "react";
import maplibregl, { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import type { Boat, Checkpoint, ProjectionPoint, ScheduledOrder, TrackPoint } from "../types";

interface NauticalMapProps {
  center?: [number, number];
  zoom?: number;
  checkpoints: Checkpoint[];
  fleet: Boat[];
  myBoatId: number | null;
  myTrack: TrackPoint[];
  projection: ProjectionPoint[];
  orders: ScheduledOrder[];
  pickingWaypoint: boolean;
  onMapClick?: (lat: number, lon: number) => void;
  onMapReady?: (map: MapLibreMap) => void;
}

const NAUTICAL_DARK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  name: "Offshore 2D Nautical Dark",
  sources: {
    "carto-dark": {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
      ],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap &copy; CARTO",
    },
  },
  layers: [
    {
      id: "ocean-background",
      type: "background",
      paint: { "background-color": "#061529" },
    },
    {
      id: "carto-dark-layer",
      type: "raster",
      source: "carto-dark",
      paint: {
        "raster-opacity": 0.72,
        "raster-saturation": -0.2,
        "raster-contrast": 0.1,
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

const EMPTY_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export const NauticalMap: React.FC<NauticalMapProps> = ({
  center = [-4.5, 48.5],
  zoom = 6,
  checkpoints,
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
      style: NAUTICAL_DARK_STYLE,
      center,
      zoom,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "nautical" }), "bottom-left");

    map.on("load", () => {
      // Register custom directional boat icons
      const meCanvas = createBoatArrowImage("#22d3ee", "#ffffff");
      const otherCanvas = createBoatArrowImage("#f59e0b", "#0f172a");
      map.addImage("boat-me", meCanvas.getContext("2d")!.getImageData(0, 0, 40, 40));
      map.addImage("boat-other", otherCanvas.getContext("2d")!.getImageData(0, 0, 40, 40));

      // Sources
      map.addSource("course-gates", { type: "geojson", data: EMPTY_FC });
      map.addSource("course-marks", { type: "geojson", data: EMPTY_FC });
      map.addSource("my-track", { type: "geojson", data: EMPTY_FC });
      map.addSource("my-projection", { type: "geojson", data: EMPTY_FC });
      map.addSource("order-waypoints", { type: "geojson", data: EMPTY_FC });
      map.addSource("fleet-boats", { type: "geojson", data: EMPTY_FC });

      // Gates & Finish lines
      map.addLayer({
        id: "course-gates-layer",
        type: "line",
        source: "course-gates",
        paint: {
          "line-color": ["case", ["==", ["get", "type"], "finish"], "#34d399", "#fbbf24"],
          "line-width": 3,
          "line-dasharray": [2, 1.5],
        },
      });

      map.addLayer({
        id: "course-marks-layer",
        type: "circle",
        source: "course-marks",
        paint: {
          "circle-radius": 5,
          "circle-color": ["case", ["==", ["get", "type"], "finish"], "#34d399", "#fbbf24"],
          "circle-stroke-color": "#050d1a",
          "circle-stroke-width": 1.5,
        },
      });

      // Past track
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

      // 24h future projection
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

      // Scheduled order waypoints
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

      // Fleet boats (rotated by heading)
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

    mapRef.current = map;
    return () => {
      loadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update cursor when picking waypoint
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickingWaypoint ? "crosshair" : "";
  }, [pickingWaypoint]);

  // Update GeoJSON sources cleanly without re-creating map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) return;

    const gatesSrc = map.getSource("course-gates") as GeoJSONSource | undefined;
    const marksSrc = map.getSource("course-marks") as GeoJSONSource | undefined;
    if (gatesSrc && marksSrc) {
      const gateFeatures: GeoJSON.Feature[] = [];
      const markFeatures: GeoJSON.Feature[] = [];
      checkpoints.forEach((cp) => {
        markFeatures.push({
          type: "Feature",
          properties: { name: cp.name, type: cp.type },
          geometry: { type: "Point", coordinates: [cp.lon, cp.lat] },
        });
        if (cp.line && cp.line.length === 2) {
          gateFeatures.push({
            type: "Feature",
            properties: { name: cp.name, type: cp.type },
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
  }, [checkpoints, fleet, myBoatId, myTrack, projection, orders]);

  return <div ref={containerRef} className="h-full w-full" />;
};
