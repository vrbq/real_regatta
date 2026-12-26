import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildHistoricalTracksGeoJson,
  HISTORICAL_EDITIONS,
  sampleHistoricalCompetitor,
  type HistoricalEdition,
} from "../engine/historicalRaces";
import type { RouteWaypoint } from "../engine/navigationTools";
import {
  bearingDeg,
  bestSailFor,
  computeDtfNm,
  computePolarData,
  computeProjection24h,
  computeSignedTwa,
  computeWindAt,
  distanceNm,
  headingFromTwa,
  moveGeodesic,
  normalizeAngle,
  polarSpeed,
  sailEfficiency,
} from "../engine/sailing";
import { getIceLimitLat, isInsideIceZone } from "../engine/weatherOverlay";
import { weatherApi } from "../services/api";
import type { Boat, PolarData, ProjectionPoint, TrackPoint } from "../types";

interface RealWindSample {
  tws: number;
  twd: number;
  u: number;
  v: number;
  source: string;
  lat: number;
  lon: number;
  simTimeMs: number;
}

export interface HistoricalRaceState {
  slug: string;
  boat: Boat;
  track: TrackPoint[];
  routeWaypoints: RouteWaypoint[];
  simTimeMs: number;
  simStartMs: number;
  speedMultiplier: number;
  paused: boolean;
}

const STORAGE_KEY = "offshore2d_historical_races_v1";

function loadHistoricalStates(): Record<string, HistoricalRaceState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveHistoricalStates(states: Record<string, HistoricalRaceState>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(states));
  } catch {
    // ignore storage errors
  }
}

function createInitialHistoricalState(edition: HistoricalEdition): HistoricalRaceState {
  const startMs = new Date(edition.startIso).getTime();
  const race = edition.race;
  const wind = computeWindAt(race.start.lat, race.start.lon, 0);
  const signedTwa = computeSignedTwa(race.start.heading, wind.twd);
  const absTwa = Math.abs(signedTwa);
  const sail = bestSailFor(absTwa, wind.tws);
  const speed = polarSpeed(race.boat_class, absTwa, wind.tws) * sailEfficiency(sail, absTwa, wind.tws);

  const boat: Boat = {
    id: 2400,
    user_id: 1,
    is_bot: false,
    race_id: race.id,
    name: "Votre IMOCA (Vous)",
    lat: race.start.lat,
    lon: race.start.lon,
    heading: race.start.heading,
    mode: "HDG",
    target_value: race.start.heading,
    sail_mode: "AUTO",
    current_sail: sail,
    sail_penalty_until: null,
    speed: Number(speed.toFixed(2)),
    tws: wind.tws,
    twd: wind.twd,
    twa: Number(signedTwa.toFixed(1)),
    is_grounded: false,
    next_checkpoint_idx: 0,
    dtf_nm: computeDtfNm(race.start.lat, race.start.lon, race.checkpoints, 0),
    last_update: new Date(startMs).toISOString(),
    finish_time: null,
    rank: 1,
  };

  return {
    slug: edition.slug,
    boat,
    track: [
      {
        id: 1,
        timestamp: boat.last_update,
        lat: boat.lat,
        lon: boat.lon,
        speed: boat.speed,
        tws: boat.tws,
        twa: boat.twa,
        heading: boat.heading,
      },
    ],
    routeWaypoints: [],
    simTimeMs: startMs,
    simStartMs: startMs,
    speedMultiplier: 360, // 6h simulées / min par défaut pour vivre le Vendée Globe dynamiquement
    paused: false,
  };
}

function stepHistoricalPlayerBoat(
  edition: HistoricalEdition,
  boat: Boat,
  routeWaypoints: RouteWaypoint[],
  dtSimSec: number,
  simTimeMs: number,
  simStartMs: number,
  windOverride?: { tws: number; twd: number } | null
): { boat: Boat; routeWaypoints: RouteWaypoint[] } {
  if (boat.finish_time) return { boat, routeWaypoints };
  const race = edition.race;
  const elapsedH = Math.max(0, (simTimeMs - simStartMs) / 3600_000);
  // Use real ERA5 historical wind when available, else synoptic fallback
  const weatherH = elapsedH % 120;
  const wind = windOverride ?? computeWindAt(boat.lat, boat.lon, weatherH);

  let remainingWps = routeWaypoints;
  let mode = boat.mode;
  let targetValue = boat.target_value;

  if (remainingWps.length > 0) {
    let idx = 0;
    while (idx < remainingWps.length && distanceNm(boat.lat, boat.lon, remainingWps[idx].lat, remainingWps[idx].lon) <= 4.0) {
      idx++;
    }
    if (idx > 0) remainingWps = remainingWps.slice(idx);
    if (remainingWps.length > 0) {
      mode = "HDG";
      targetValue = Number(bearingDeg(boat.lat, boat.lon, remainingWps[0].lat, remainingWps[0].lon).toFixed(1));
    }
  }

  const heading = mode === "TWA" ? headingFromTwa(wind.twd, targetValue) : normalizeAngle(targetValue);
  const signedTwa = computeSignedTwa(heading, wind.twd);
  const absTwa = Math.abs(signedTwa);
  const sail = boat.sail_mode === "AUTO" ? bestSailFor(absTwa, wind.tws) : boat.current_sail;

  let penaltyUntilMs = boat.sail_penalty_until ? new Date(boat.sail_penalty_until).getTime() : 0;
  if (sail !== boat.current_sail) {
    penaltyUntilMs = simTimeMs + 300_000;
  }

  let speed = polarSpeed(race.boat_class, absTwa, wind.tws) * sailEfficiency(sail, absTwa, wind.tws);
  if (penaltyUntilMs > simTimeMs) speed *= 0.7;

  const stepDist = speed * (dtSimSec / 3600);
  let [nextLat, nextLon] = moveGeodesic(boat.lat, boat.lon, heading, stepDist);

  if (remainingWps.length > 0 && distanceNm(boat.lat, boat.lon, remainingWps[0].lat, remainingWps[0].lon) <= Math.max(4.0, stepDist)) {
    nextLat = remainingWps[0].lat;
    nextLon = remainingWps[0].lon;
    remainingWps = remainingWps.slice(1);
  }

  // Enforce Antarctic Ice Exclusion Zone (ZEA)
  let grounded = false;
  if (isInsideIceZone(nextLat, nextLon)) {
    grounded = true;
    nextLat = getIceLimitLat(nextLon) + 0.05;
    speed = Number((speed * 0.1).toFixed(2));
  }

  let nextIdx = boat.next_checkpoint_idx;
  let finishTime = boat.finish_time;
  if (nextIdx < race.checkpoints.length) {
    const cp = race.checkpoints[nextIdx];
    if (distanceNm(nextLat, nextLon, cp.lat, cp.lon) <= cp.radius_nm) {
      nextIdx += 1;
      if (nextIdx >= race.checkpoints.length) {
        finishTime = new Date(simTimeMs).toISOString();
      }
    }
  }

  return {
    routeWaypoints: remainingWps,
    boat: {
      ...boat,
      mode,
      target_value: targetValue,
      lat: Number(nextLat.toFixed(5)),
      lon: Number(nextLon.toFixed(5)),
      heading: Number(heading.toFixed(1)),
      twa: Number(signedTwa.toFixed(1)),
      tws: wind.tws,
      twd: wind.twd,
      current_sail: sail,
      sail_penalty_until: penaltyUntilMs > simTimeMs ? new Date(penaltyUntilMs).toISOString() : null,
      speed: Number(speed.toFixed(2)),
      is_grounded: grounded,
      next_checkpoint_idx: nextIdx,
      dtf_nm: computeDtfNm(nextLat, nextLon, race.checkpoints, nextIdx),
      last_update: new Date(simTimeMs).toISOString(),
      finish_time: finishTime,
    },
  };
}

export function useHistoricalRace(active: boolean, activeSlug: string | null) {
  const [histMap, setHistMap] = useState<Record<string, HistoricalRaceState>>(() => loadHistoricalStates());
  const histMapRef = useRef(histMap);
  histMapRef.current = histMap;

  const realWindRef = useRef<RealWindSample | null>(null);
  const fetchingWindRef = useRef(false);
  const [windSource, setWindSource] = useState<"era5-real" | "synoptic">("synoptic");

  useEffect(() => {
    const id = window.setTimeout(() => saveHistoricalStates(histMap), 400);
    return () => window.clearTimeout(id);
  }, [histMap]);

  const activeEdition = useMemo(
    () => HISTORICAL_EDITIONS.find((e) => e.slug === activeSlug) || HISTORICAL_EDITIONS[0],
    [activeSlug]
  );

  const activeState = activeSlug ? histMap[activeSlug] || null : null;

  // Keep player boat wind synced with real ERA5 historical reanalysis for the exact date & position
  const activeLat = activeState?.boat.lat ?? null;
  const activeLon = activeState?.boat.lon ?? null;
  const activeSimMs = activeState?.simTimeMs ?? null;

  useEffect(() => {
    if (!active || !activeSlug || activeLat === null || activeLon === null || activeSimMs === null) {
      return;
    }
    const prev = realWindRef.current;
    const movedDeg = prev ? Math.hypot(activeLat - prev.lat, activeLon - prev.lon) : 999;
    const elapsedH = prev ? Math.abs(activeSimMs - prev.simTimeMs) / 3600_000 : 999;
    if (prev && movedDeg < 0.5 && elapsedH < 2.0) return;
    if (fetchingWindRef.current) return;

    let cancelled = false;
    fetchingWindRef.current = true;
    const targetIso = new Date(activeSimMs).toISOString();

    weatherApi
      .getHistoricalPoint(activeLat, activeLon, targetIso)
      .then((wp) => {
        if (cancelled) return;
        realWindRef.current = {
          tws: wp.tws,
          twd: wp.twd,
          u: wp.u,
          v: wp.v,
          source: wp.source,
          lat: activeLat,
          lon: activeLon,
          simTimeMs: activeSimMs,
        };
        setWindSource(wp.source === "era5-real" ? "era5-real" : "synoptic");
      })
      .catch(() => {
        // Keep previous sample or synoptic fallback seamlessly
      })
      .finally(() => {
        fetchingWindRef.current = false;
      });

    return () => {
      cancelled = true;
    };
  }, [active, activeSlug, activeLat, activeLon, activeSimMs]);

  const startOrResumeHistorical = useCallback((slug: string) => {
    const ed = HISTORICAL_EDITIONS.find((e) => e.slug === slug);
    if (!ed) return;
    realWindRef.current = null;
    setHistMap((prev) => {
      if (prev[slug]) return prev;
      const next = { ...prev, [slug]: createInitialHistoricalState(ed) };
      saveHistoricalStates(next);
      return next;
    });
  }, []);

  const stopHistoricalRace = useCallback((slug: string) => {
    setHistMap((prev) => {
      const next = { ...prev };
      delete next[slug];
      saveHistoricalStates(next);
      return next;
    });
  }, []);

  // Smooth 5 FPS simulation tick for active historical edition
  useEffect(() => {
    if (!active || !activeSlug) return;
    const tickMs = 200;
    const id = window.setInterval(() => {
      setHistMap((prev) => {
        const st = prev[activeSlug];
        if (!st || st.paused || st.boat.finish_time) return prev;
        const ed = HISTORICAL_EDITIONS.find((e) => e.slug === activeSlug);
        if (!ed) return prev;

        const dtSimSec = st.speedMultiplier * (tickMs / 1000);
        const nextSimMs = st.simTimeMs + dtSimSec * 1000;
        const stepped = stepHistoricalPlayerBoat(
          ed,
          st.boat,
          st.routeWaypoints || [],
          dtSimSec,
          nextSimMs,
          st.simStartMs,
          realWindRef.current
        );
        const nextBoat = stepped.boat;
        const lastTp = st.track[st.track.length - 1];
        const nextTrack =
          !lastTp || Math.hypot(nextBoat.lat - lastTp.lat, nextBoat.lon - lastTp.lon) > 0.08
            ? [
                ...st.track.slice(-300),
                {
                  id: st.track.length + 1,
                  timestamp: nextBoat.last_update,
                  lat: nextBoat.lat,
                  lon: nextBoat.lon,
                  speed: nextBoat.speed,
                  tws: nextBoat.tws,
                  twa: nextBoat.twa,
                  heading: nextBoat.heading,
                },
              ]
            : st.track;

        return {
          ...prev,
          [activeSlug]: {
            ...st,
            boat: nextBoat,
            routeWaypoints: stepped.routeWaypoints,
            track: nextTrack,
            simTimeMs: nextSimMs,
          },
        };
      });
    }, tickMs);
    return () => window.clearInterval(id);
  }, [active, activeSlug]);

  const updateControl = useCallback(
    async (payload: {
      mode?: "HDG" | "TWA";
      target_value?: number;
      sail_mode?: "AUTO" | "MANUAL";
      current_sail?: Boat["current_sail"];
    }) => {
      if (!activeSlug) return;
      setHistMap((prev) => {
        const st = prev[activeSlug];
        const ed = HISTORICAL_EDITIONS.find((e) => e.slug === activeSlug);
        if (!st || !ed) return prev;

        const mode = payload.mode ?? st.boat.mode;
        const target =
          payload.target_value !== undefined
            ? mode === "HDG"
              ? Number(normalizeAngle(payload.target_value).toFixed(1))
              : Number(Math.max(-180, Math.min(180, payload.target_value)).toFixed(1))
            : st.boat.target_value;

        const weatherH = Math.max(0, (st.simTimeMs - st.simStartMs) / 3600_000) % 120;
        const wind = realWindRef.current ?? computeWindAt(st.boat.lat, st.boat.lon, weatherH);
        const heading = mode === "TWA" ? headingFromTwa(wind.twd, target) : normalizeAngle(target);
        const signedTwa = computeSignedTwa(heading, wind.twd);
        const sailMode = payload.sail_mode ?? st.boat.sail_mode;
        const currentSail = payload.current_sail ?? st.boat.current_sail;

        let penaltyUntil = st.boat.sail_penalty_until;
        if (payload.current_sail && payload.current_sail !== st.boat.current_sail) {
          penaltyUntil = new Date(st.simTimeMs + 300_000).toISOString();
        }
        let speed =
          polarSpeed(ed.race.boat_class, Math.abs(signedTwa), wind.tws) *
          sailEfficiency(currentSail, Math.abs(signedTwa), wind.tws);
        if (penaltyUntil && new Date(penaltyUntil).getTime() > st.simTimeMs) speed *= 0.7;

        const steeringChanged = payload.mode !== undefined || payload.target_value !== undefined;
        return {
          ...prev,
          [activeSlug]: {
            ...st,
            routeWaypoints: steeringChanged ? [] : st.routeWaypoints,
            boat: {
              ...st.boat,
              mode,
              target_value: target,
              heading: Number(heading.toFixed(1)),
              twa: Number(signedTwa.toFixed(1)),
              sail_mode: sailMode,
              current_sail: currentSail,
              sail_penalty_until: penaltyUntil,
              speed: Number(speed.toFixed(2)),
            },
          },
        };
      });
    },
    [activeSlug]
  );

  const addRouteWaypoint = useCallback(
    (lat: number, lon: number) => {
      if (!activeSlug) return;
      setHistMap((prev) => {
        const st = prev[activeSlug];
        if (!st) return prev;
        const cur = st.routeWaypoints || [];
        if (cur.length >= 12) return prev;
        const wp: RouteWaypoint = {
          id: `hwp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          lat: Number(lat.toFixed(5)),
          lon: Number(lon.toFixed(5)),
        };
        const nextWps = [...cur, wp];
        const first = nextWps[0];
        const brg = Number(bearingDeg(st.boat.lat, st.boat.lon, first.lat, first.lon).toFixed(1));
        return {
          ...prev,
          [activeSlug]: {
            ...st,
            routeWaypoints: nextWps,
            boat: { ...st.boat, mode: "HDG", target_value: brg, heading: brg },
          },
        };
      });
    },
    [activeSlug]
  );

  const removeLastRouteWaypoint = useCallback(() => {
    if (!activeSlug) return;
    setHistMap((prev) => {
      const st = prev[activeSlug];
      if (!st) return prev;
      return { ...prev, [activeSlug]: { ...st, routeWaypoints: (st.routeWaypoints || []).slice(0, -1) } };
    });
  }, [activeSlug]);

  const removeRouteWaypoint = useCallback(
    (id: string) => {
      if (!activeSlug) return;
      setHistMap((prev) => {
        const st = prev[activeSlug];
        if (!st) return prev;
        return {
          ...prev,
          [activeSlug]: { ...st, routeWaypoints: (st.routeWaypoints || []).filter((w) => w.id !== id) },
        };
      });
    },
    [activeSlug]
  );

  const clearRouteWaypoints = useCallback(() => {
    if (!activeSlug) return;
    setHistMap((prev) => {
      const st = prev[activeSlug];
      if (!st) return prev;
      return { ...prev, [activeSlug]: { ...st, routeWaypoints: [] } };
    });
  }, [activeSlug]);

  const togglePause = useCallback(() => {
    if (!activeSlug) return;
    setHistMap((prev) => {
      const st = prev[activeSlug];
      if (!st) return prev;
      return { ...prev, [activeSlug]: { ...st, paused: !st.paused } };
    });
  }, [activeSlug]);

  const setSpeedMultiplier = useCallback(
    (mult: number) => {
      if (!activeSlug) return;
      setHistMap((prev) => {
        const st = prev[activeSlug];
        if (!st) return prev;
        return { ...prev, [activeSlug]: { ...st, speedMultiplier: mult, paused: false } };
      });
    },
    [activeSlug]
  );

  const fastForwardHours = useCallback(
    (hours: number) => {
      if (!activeSlug) return;
      setHistMap((prev) => {
        const st = prev[activeSlug];
        const ed = HISTORICAL_EDITIONS.find((e) => e.slug === activeSlug);
        if (!st || !ed || st.boat.finish_time) return prev;
        let curBoat = st.boat;
        let curWps = st.routeWaypoints || [];
        let curMs = st.simTimeMs;
        const steps = Math.max(6, Math.round(hours * 2)); // 30-min substeps
        const stepSec = (hours * 3600) / steps;
        const added: TrackPoint[] = [];
        for (let i = 0; i < steps; i++) {
          curMs += stepSec * 1000;
          const stepped = stepHistoricalPlayerBoat(
            ed,
            curBoat,
            curWps,
            stepSec,
            curMs,
            st.simStartMs,
            realWindRef.current
          );
          curBoat = stepped.boat;
          curWps = stepped.routeWaypoints;
          added.push({
            id: curMs + i,
            timestamp: curBoat.last_update,
            lat: curBoat.lat,
            lon: curBoat.lon,
            speed: curBoat.speed,
            tws: curBoat.tws,
            twa: curBoat.twa,
            heading: curBoat.heading,
          });
          if (curBoat.finish_time) break;
        }
        return {
          ...prev,
          [activeSlug]: {
            ...st,
            boat: curBoat,
            routeWaypoints: curWps,
            simTimeMs: curMs,
            track: [...st.track.slice(-300), ...added],
          },
        };
      });
    },
    [activeSlug]
  );

  const { fleet, projection, polar, historicalTracksGeoJson, myRankedBoat } = useMemo(() => {
    if (!activeState) {
      return {
        fleet: [] as Boat[],
        projection: [] as ProjectionPoint[],
        polar: null as PolarData | null,
        historicalTracksGeoJson: null as GeoJSON.FeatureCollection | null,
        myRankedBoat: null as Boat | null,
      };
    }

    const elapsedHours = Math.max(0, (activeState.simTimeMs - activeState.simStartMs) / 3600_000);
    const competitors: Boat[] = activeEdition.competitors.map((comp) =>
      sampleHistoricalCompetitor(comp, elapsedHours, activeEdition.race.checkpoints, activeState.simStartMs)
    );

    const playerBoat: Boat = { ...activeState.boat };
    const all = [playerBoat, ...competitors].sort((a, b) => {
      if (a.finish_time && b.finish_time) {
        return new Date(a.finish_time).getTime() - new Date(b.finish_time).getTime();
      }
      if (a.finish_time) return -1;
      if (b.finish_time) return 1;
      if (a.next_checkpoint_idx !== b.next_checkpoint_idx) {
        return b.next_checkpoint_idx - a.next_checkpoint_idx;
      }
      return a.dtf_nm - b.dtf_nm;
    });
    all.forEach((item, idx) => {
      item.rank = idx + 1;
    });

    const proj = computeProjection24h(
      playerBoat.lat,
      playerBoat.lon,
      playerBoat.mode,
      playerBoat.target_value,
      activeEdition.race.boat_class,
      [],
      activeState.routeWaypoints || []
    );
    const pol = computePolarData(activeEdition.race.boat_class, playerBoat.tws, playerBoat.twa, playerBoat.speed);
    const tracksGeo = buildHistoricalTracksGeoJson(activeEdition.competitors, elapsedHours, 3);

    return {
      fleet: all,
      projection: proj,
      polar: pol,
      historicalTracksGeoJson: tracksGeo,
      myRankedBoat: playerBoat,
    };
  }, [activeState, activeEdition]);

  return {
    histMap,
    activeEdition,
    activeState,
    myBoat: myRankedBoat,
    routeWaypoints: activeState?.routeWaypoints || [],
    fleet,
    projection,
    polar,
    historicalTracksGeoJson,
    windSource,
    startOrResumeHistorical,
    stopHistoricalRace,
    updateControl,
    addRouteWaypoint,
    removeLastRouteWaypoint,
    removeRouteWaypoint,
    clearRouteWaypoints,
    togglePause,
    setSpeedMultiplier,
    fastForwardHours,
  };
}
