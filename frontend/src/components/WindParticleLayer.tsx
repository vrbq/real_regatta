import React, { useEffect, useRef } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { computeWindAt } from "../engine/sailing";
import { weatherApi } from "../services/api";
import type { WeatherGrid } from "../types";

interface WindParticleLayerProps {
  map: MapLibreMap | null;
  offsetHours: number;
  visible?: boolean;
  historicalBaseTimestampMs?: number | null;
  customGridProvider?: (
    minLat: number,
    maxLat: number,
    minLon: number,
    maxLon: number,
    offsetHours: number
  ) => WeatherGrid;
}

interface Particle {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

function sampleUV(grid: WeatherGrid, lat: number, lon: number): [number, number] | null {
  if (lat < grid.min_lat || lat > grid.max_lat || lon < grid.min_lon || lon > grid.max_lon) {
    return null;
  }
  const fy = ((lat - grid.min_lat) / Math.max(grid.max_lat - grid.min_lat, 1e-6)) * (grid.ny - 1);
  const fx = ((lon - grid.min_lon) / Math.max(grid.max_lon - grid.min_lon, 1e-6)) * (grid.nx - 1);
  const i0 = Math.max(0, Math.min(grid.ny - 1, Math.floor(fy)));
  const i1 = Math.min(grid.ny - 1, i0 + 1);
  const j0 = Math.max(0, Math.min(grid.nx - 1, Math.floor(fx)));
  const j1 = Math.min(grid.nx - 1, j0 + 1);
  const dy = fy - i0;
  const dx = fx - j0;

  const u00 = grid.u[i0][j0];
  const u01 = grid.u[i0][j1];
  const u10 = grid.u[i1][j0];
  const u11 = grid.u[i1][j1];
  const u = (u00 + (u01 - u00) * dx) * (1 - dy) + (u10 + (u11 - u10) * dx) * dy;

  const v00 = grid.v[i0][j0];
  const v01 = grid.v[i0][j1];
  const v10 = grid.v[i1][j0];
  const v11 = grid.v[i1][j1];
  const v = (v00 + (v01 - v00) * dx) * (1 - dy) + (v10 + (v11 - v10) * dx) * dy;
  return [u, v];
}

function speedToColor(knots: number): string {
  if (knots < 8) return "rgba(56, 189, 248, 0.72)";     // light sky
  if (knots < 16) return "rgba(34, 211, 238, 0.82)";    // cyan
  if (knots < 24) return "rgba(52, 211, 153, 0.88)";    // emerald
  if (knots < 32) return "rgba(251, 191, 36, 0.92)";    // amber
  return "rgba(251, 113, 133, 0.95)";                   // rose gale
}

export const WindParticleLayer: React.FC<WindParticleLayerProps> = ({
  map,
  offsetHours,
  visible = true,
  historicalBaseTimestampMs = null,
  customGridProvider,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridRef = useRef<WeatherGrid | null>(null);
  const offsetRef = useRef<number>(offsetHours);
  const providerRef = useRef(customGridProvider);
  // Quantize historical timestamp to 3-hour buckets so high speed multipliers don't spam fetches
  const historicalBucketMs =
    historicalBaseTimestampMs !== null
      ? Math.floor((historicalBaseTimestampMs + offsetHours * 3600_000) / (3 * 3600_000)) *
        (3 * 3600_000)
      : null;
  const historicalBucketRef = useRef<number | null>(historicalBucketMs);
  offsetRef.current = offsetHours;
  providerRef.current = customGridProvider;
  historicalBucketRef.current = historicalBucketMs;

  useEffect(() => {
    if (!map || !visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let isDisposed = false;
    let fetchTimer: number | null = null;
    const particleCount = window.innerWidth < 768 ? 260 : 520;
    const particles: Particle[] = [];

    const resizeCanvas = () => {
      const parent = map.getContainer();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(parent.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(parent.clientHeight * dpr));
      canvas.style.width = `${parent.clientWidth}px`;
      canvas.style.height = `${parent.clientHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, parent.clientWidth, parent.clientHeight);
    };

    const spawnParticle = (w: number, h: number): Particle => ({
      x: Math.random() * w,
      y: Math.random() * h,
      age: Math.floor(Math.random() * 60),
      maxAge: 55 + Math.floor(Math.random() * 55),
    });

    const resetParticles = () => {
      const parent = map.getContainer();
      particles.length = 0;
      for (let i = 0; i < particleCount; i++) {
        particles.push(spawnParticle(parent.clientWidth, parent.clientHeight));
      }
    };

    const fetchGrid = async () => {
      if (isDisposed) return;
      const bounds = map.getBounds();
      const padLat = Math.max(1.0, (bounds.getNorth() - bounds.getSouth()) * 0.15);
      const padLon = Math.max(1.0, (bounds.getEast() - bounds.getWest()) * 0.15);
      const minLat = Math.max(-80, bounds.getSouth() - padLat);
      const maxLat = Math.min(80, bounds.getNorth() + padLat);
      const minLon = Math.max(-180, bounds.getWest() - padLon);
      const maxLon = Math.min(180, bounds.getEast() + padLon);
      if (providerRef.current) {
        gridRef.current = providerRef.current(minLat, maxLat, minLon, maxLon, offsetRef.current);
        return;
      }
      try {
        const histMs = historicalBucketRef.current;
        const g =
          histMs !== null
            ? await weatherApi.getHistoricalGrid(
                minLat,
                maxLat,
                minLon,
                maxLon,
                new Date(histMs).toISOString(),
                24,
                18
              )
            : await weatherApi.getGrid(minLat, maxLat, minLon, maxLon, offsetRef.current, 24, 18);
        if (!isDisposed) {
          gridRef.current = g;
        }
      } catch {
        // Fallback to local synoptic U/V model so particles always animate cleanly
        if (!isDisposed) {
          const nx = 24;
          const ny = 18;
          const uRows: number[][] = [];
          const vRows: number[][] = [];
          for (let j = 0; j < ny; j++) {
            const lat = minLat + ((maxLat - minLat) * j) / Math.max(1, ny - 1);
            const uRow: number[] = [];
            const vRow: number[] = [];
            for (let i = 0; i < nx; i++) {
              const lon = minLon + ((maxLon - minLon) * i) / Math.max(1, nx - 1);
              const w = computeWindAt(lat, lon, offsetRef.current);
              uRow.push(Number(w.u.toFixed(2)));
              vRow.push(Number(w.v.toFixed(2)));
            }
            uRows.push(uRow);
            vRows.push(vRow);
          }
          gridRef.current = {
            source: "synoptic-local",
            offset_hours: offsetRef.current,
            max_offset_hours: 120,
            timestamp: new Date(Date.now() + offsetRef.current * 3600_000).toISOString(),
            min_lat: minLat,
            max_lat: maxLat,
            min_lon: minLon,
            max_lon: maxLon,
            nx,
            ny,
            u: uRows,
            v: vRows,
          };
        }
      }
    };

    const scheduleFetch = () => {
      if (fetchTimer !== null) window.clearTimeout(fetchTimer);
      fetchTimer = window.setTimeout(() => {
        void fetchGrid();
      }, 180);
    };

    const handleMoveStart = () => {
      const parent = map.getContainer();
      ctx.clearRect(0, 0, parent.clientWidth, parent.clientHeight);
    };

    resizeCanvas();
    resetParticles();
    void fetchGrid();

    map.on("resize", resizeCanvas);
    map.on("movestart", handleMoveStart);
    map.on("moveend", scheduleFetch);

    const step = () => {
      if (isDisposed) return;
      const parent = map.getContainer();
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      const grid = gridRef.current;

      // Fade previous trails smoothly without darkening the map underneath
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = "rgba(0, 0, 0, 0.90)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";

      if (grid) {
        ctx.lineWidth = 1.45;
        ctx.lineCap = "round";

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (p.age >= p.maxAge || p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
            particles[i] = spawnParticle(w, h);
            continue;
          }
          const lngLat = map.unproject([p.x, p.y]);
          const uv = sampleUV(grid, lngLat.lat, lngLat.lng);
          if (!uv) {
            particles[i] = spawnParticle(w, h);
            continue;
          }
          const [u, v] = uv;
          const speed = Math.hypot(u, v);
          // Scale velocity in pixels/frame (v points north -> -y in screen coordinates)
          const scale = 0.14;
          const nx = p.x + u * scale;
          const ny = p.y - v * scale;

          ctx.strokeStyle = speedToColor(speed);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          p.x = nx;
          p.y = ny;
          p.age += 1;
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      if (fetchTimer !== null) window.clearTimeout(fetchTimer);
      map.off("resize", resizeCanvas);
      map.off("movestart", handleMoveStart);
      map.off("moveend", scheduleFetch);
    };
  }, [map, visible]);

  // Refetch grid immediately when offsetHours, historicalBucketMs, or customGridProvider changes
  useEffect(() => {
    if (!map || !visible) return;
    let cancelled = false;
    const bounds = map.getBounds();
    const minLat = Math.max(-80, bounds.getSouth() - 1);
    const maxLat = Math.min(80, bounds.getNorth() + 1);
    const minLon = Math.max(-180, bounds.getWest() - 1);
    const maxLon = Math.min(180, bounds.getEast() + 1);
    if (customGridProvider) {
      gridRef.current = customGridProvider(minLat, maxLat, minLon, maxLon, offsetHours);
      return;
    }
    const fetchPromise =
      historicalBucketMs !== null
        ? weatherApi.getHistoricalGrid(
            minLat,
            maxLat,
            minLon,
            maxLon,
            new Date(historicalBucketMs).toISOString(),
            24,
            18
          )
        : weatherApi.getGrid(minLat, maxLat, minLon, maxLon, offsetHours, 24, 18);

    fetchPromise
      .then((g) => {
        if (!cancelled) gridRef.current = g;
      })
      .catch(() => {
        if (!cancelled) {
          const nx = 24;
          const ny = 18;
          const uRows: number[][] = [];
          const vRows: number[][] = [];
          for (let j = 0; j < ny; j++) {
            const lat = minLat + ((maxLat - minLat) * j) / Math.max(1, ny - 1);
            const uRow: number[] = [];
            const vRow: number[] = [];
            for (let i = 0; i < nx; i++) {
              const lon = minLon + ((maxLon - minLon) * i) / Math.max(1, nx - 1);
              const w = computeWindAt(lat, lon, offsetHours);
              uRow.push(Number(w.u.toFixed(2)));
              vRow.push(Number(w.v.toFixed(2)));
            }
            uRows.push(uRow);
            vRows.push(vRow);
          }
          gridRef.current = {
            source: "synoptic-local",
            offset_hours: offsetHours,
            max_offset_hours: 120,
            timestamp: new Date(Date.now() + offsetHours * 3600_000).toISOString(),
            min_lat: minLat,
            max_lat: maxLat,
            min_lon: minLon,
            max_lon: maxLon,
            nx,
            ny,
            u: uRows,
            v: vRows,
          };
        }
      });
    return () => {
      cancelled = true;
    };
  }, [map, offsetHours, historicalBucketMs, visible, customGridProvider]);

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10"
      aria-hidden="true"
    />
  );
};
