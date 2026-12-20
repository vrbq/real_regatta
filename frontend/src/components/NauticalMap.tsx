import React, { useEffect, useRef } from "react";
import maplibregl, { Map as MapLibreMap } from "maplibre-gl";

interface NauticalMapProps {
  center?: [number, number];
  zoom?: number;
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
      paint: {
        "background-color": "#061529",
      },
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

export const NauticalMap: React.FC<NauticalMapProps> = ({
  center = [-4.5, 48.2],
  zoom = 5.5,
  onMapReady,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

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
      onMapReady?.(map);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} className="h-full w-full" />;
};
