import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  RACES,
  sailEfficiency,
  type RaceConfig,
} from "../engine/sailing";
import { getIceLimitLat, isInsideIceZone } from "../engine/weatherOverlay";
import type { Boat, PolarData, ProjectionPoint, TrackPoint } from "../types";

export interface SoloRaceState {
  slug: string;
  boat: Boat;
  track: TrackPoint[];
  routeWaypoints?: RouteWaypoint[];
  simTimeMs: number;
  simStartMs: number;
  speedMultiplier: number;
  paused: boolean;
}

const SOLO_STORAGE_KEY = "offshore2d_solo_races_v1";

function loadSoloStates(): Record<string, SoloRaceState> {
  try {
    const raw = localStorage.getItem(SOLO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveSoloStates(states: Record<string, SoloRaceState>): void {
  try {
    localStorage.setItem(SOLO_STORAGE_KEY, JSON.stringify(states));
  } catch {
    // ignore storage errors
  }
}

function createInitialSoloState(race: RaceConfig): SoloRaceState {
  const nowMs = Date.now();
  const wind = computeWindAt(race.start.lat, race.start.lon, 0);
  const signedTwa = computeSignedTwa(race.start.heading, wind.twd);
  const absTwa = Math.abs(signedTwa);
  const sail = bestSailFor(absTwa, wind.tws);
  const speed = polarSpeed(race.boat_class, absTwa, wind.tws) * sailEfficiency(sail, absTwa, wind.tws);

  const boat: Boat = {
    id: 500 + race.id,
    user_id: 1,
    is_bot: false,
    race_id: race.id,
    name: "Votre Voilier (Solo)",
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
    last_update: new Date(nowMs).toISOString(),
    finish_time: null,
    rank: 1,
  };

  return {
    slug: race.slug,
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
    simTimeMs: nowMs,
    simStartMs: nowMs,
    speedMultiplier: 1, // Temps réel par défaut (accélération réservée au mode Admin)
    paused: false,
  };
}

function stepSoloBoat(
  race: RaceConfig,
  boat: Boat,
  routeWaypoints: RouteWaypoint[],
  dtSimSec: number,
  simTimeMs: number,
  simStartMs: number
): { boat: Boat; routeWaypoints: RouteWaypoint[] } {
  if (boat.finish_time) return { boat, routeWaypoints };
  const offsetH = Math.min(120, Math.max(0, (simTimeMs - simStartMs) / 3600_000));
  const wind = computeWindAt(boat.lat, boat.lon, offsetH);

  // Follow chained route waypoints automatically if present
  let remainingWps = routeWaypoints;
  let mode = boat.mode;
  let targetValue = boat.target_value;

  if (remainingWps.length > 0) {
    let idx = 0;
    while (idx < remainingWps.length && distanceNm(boat.lat, boat.lon, remainingWps[idx].lat, remainingWps[idx].lon) <= 2.5) {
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

  // If step reaches first waypoint, snap cleanly & pop it
  if (remainingWps.length > 0 && distanceNm(boat.lat, boat.lon, remainingWps[0].lat, remainingWps[0].lon) <= Math.max(2.5, stepDist)) {
    nextLat = remainingWps[0].lat;
    nextLon = remainingWps[0].lon;
    remainingWps = remainingWps.slice(1);
  }

  // Enforce Antarctic Ice Exclusion Zone (ZEA) on Tour du Monde
  let grounded = false;
  if (race.slug === "tour-du-monde" && isInsideIceZone(nextLat, nextLon)) {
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

export function useSoloRaces(active: boolean, activeSlug: string | null) {
  const [soloMap, setSoloMap] = useState<Record<string, SoloRaceState>>(() => loadSoloStates());
  const soloMapRef = useRef(soloMap);
  soloMapRef.current = soloMap;

  // Persist to localStorage periodically (every 2s when changed)
  useEffect(() => {
    const id = window.setTimeout(() => saveSoloStates(soloMap), 400);
    return () => window.clearTimeout(id);
  }, [soloMap]);

  const activeRace = useMemo(
    () => RACES.find((r) => r.slug === activeSlug) || RACES[0],
    [activeSlug]
  );

  const activeState = activeSlug ? soloMap[activeSlug] || null : null;

  const startOrResumeSolo = useCallback((slug: string) => {
    const race = RACES.find((r) => r.slug === slug);
    if (!race) return;
    setSoloMap((prev) => {
      if (prev[slug]) return prev;
      const next = { ...prev, [slug]: createInitialSoloState(race) };
      saveSoloStates(next);
      return next;
    });
  }, []);

  const stopSoloRace = useCallback((slug: string) => {
    setSoloMap((prev) => {
      const next = { ...prev };
      delete next[slug];
      saveSoloStates(next);
      return next;
    });
  }, []);

  // Smooth 5 FPS simulation tick for active solo race
  useEffect(() => {
    if (!active || !activeSlug) return;
    const tickMs = 200;
    const id = window.setInterval(() => {
      setSoloMap((prev) => {
        const st = prev[activeSlug];
        if (!st || st.paused || st.boat.finish_time) return prev;
        const race = RACES.find((r) => r.slug === activeSlug);
        if (!race) return prev;

        const dtSimSec = st.speedMultiplier * (tickMs / 1000);
        const nextSimMs = st.simTimeMs + dtSimSec * 1000;
        const stepped = stepSoloBoat(race, st.boat, st.routeWaypoints || [], dtSimSec, nextSimMs, st.simStartMs);
        const nextBoat = stepped.boat;
        const lastTp = st.track[st.track.length - 1];
        const nextTrack =
          !lastTp || Math.hypot(nextBoat.lat - lastTp.lat, nextBoat.lon - lastTp.lon) > 0.015
            ? [
                ...st.track.slice(-240),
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
      setSoloMap((prev) => {
        const st = prev[activeSlug];
        const race = RACES.find((r) => r.slug === activeSlug);
        if (!st || !race) return prev;

        const mode = payload.mode ?? st.boat.mode;
        const target =
          payload.target_value !== undefined
            ? mode === "HDG"
              ? Number(normalizeAngle(payload.target_value).toFixed(1))
              : Number(Math.max(-180, Math.min(180, payload.target_value)).toFixed(1))
            : st.boat.target_value;

        const offsetH = Math.min(120, Math.max(0, (st.simTimeMs - st.simStartMs) / 3600_000));
        const wind = computeWindAt(st.boat.lat, st.boat.lon, offsetH);
        const heading = mode === "TWA" ? headingFromTwa(wind.twd, target) : normalizeAngle(target);
        const signedTwa = computeSignedTwa(heading, wind.twd);
        const sailMode = payload.sail_mode ?? st.boat.sail_mode;
        const currentSail = payload.current_sail ?? st.boat.current_sail;

        let penaltyUntil = st.boat.sail_penalty_until;
        if (payload.current_sail && payload.current_sail !== st.boat.current_sail) {
          penaltyUntil = new Date(st.simTimeMs + 300_000).toISOString();
        }
        let speed =
          polarSpeed(race.boat_class, Math.abs(signedTwa), wind.tws) *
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
      setSoloMap((prev) => {
        const st = prev[activeSlug];
        if (!st) return prev;
        const cur = st.routeWaypoints || [];
        if (cur.length >= 12) return prev;
        const wp: RouteWaypoint = {
          id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          lat: Number(lat.toFixed(5)),
          lon: Number(lon.toFixed(5)),
        };
        const nextWps = [...cur, wp];
        // Point boat immediately toward first waypoint
        const first = nextWps[0];
        const brg = Number(bearingDeg(st.boat.lat, st.boat.lon, first.lat, first.lon).toFixed(1));
        return {
          ...prev,
          [activeSlug]: {
            ...st,
            routeWaypoints: nextWps,
            boat: {
              ...st.boat,
              mode: "HDG",
              target_value: brg,
              heading: brg,
            },
          },
        };
      });
    },
    [activeSlug]
  );

  const removeLastRouteWaypoint = useCallback(() => {
    if (!activeSlug) return;
    setSoloMap((prev) => {
      const st = prev[activeSlug];
      if (!st) return prev;
      const cur = st.routeWaypoints || [];
      return { ...prev, [activeSlug]: { ...st, routeWaypoints: cur.slice(0, -1) } };
    });
  }, [activeSlug]);

  const removeRouteWaypoint = useCallback(
    (id: string) => {
      if (!activeSlug) return;
      setSoloMap((prev) => {
        const st = prev[activeSlug];
        if (!st) return prev;
        const cur = st.routeWaypoints || [];
        return { ...prev, [activeSlug]: { ...st, routeWaypoints: cur.filter((w) => w.id !== id) } };
      });
    },
    [activeSlug]
  );

  const clearRouteWaypoints = useCallback(() => {
    if (!activeSlug) return;
    setSoloMap((prev) => {
      const st = prev[activeSlug];
      if (!st) return prev;
      return { ...prev, [activeSlug]: { ...st, routeWaypoints: [] } };
    });
  }, [activeSlug]);

  const togglePause = useCallback(() => {
    if (!activeSlug) return;
    setSoloMap((prev) => {
      const st = prev[activeSlug];
      if (!st) return prev;
      return { ...prev, [activeSlug]: { ...st, paused: !st.paused } };
    });
  }, [activeSlug]);

  const setSpeedMultiplier = useCallback(
    (mult: number) => {
      if (!activeSlug) return;
      setSoloMap((prev) => {
        const st = prev[activeSlug];
        if (!st) return prev;
        return { ...prev, [activeSlug]: { ...st, speedMultiplier: mult, paused: false } };
      });
    },
    [activeSlug]
  );

  const fastForward30m = useCallback(() => {
    if (!activeSlug) return;
    setSoloMap((prev) => {
      const st = prev[activeSlug];
      const race = RACES.find((r) => r.slug === activeSlug);
      if (!st || !race || st.boat.finish_time) return prev;
      let curBoat = st.boat;
      let curWps = st.routeWaypoints || [];
      let curMs = st.simTimeMs;
      const added: TrackPoint[] = [];
      for (let i = 0; i < 15; i++) {
        curMs += 120_000;
        const stepped = stepSoloBoat(race, curBoat, curWps, 120, curMs, st.simStartMs);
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
          track: [...st.track.slice(-240), ...added],
        },
      };
    });
  }, [activeSlug]);

  const { fleet, projection, polar } = useMemo(() => {
    if (!activeState) return { fleet: [], projection: [] as ProjectionPoint[], polar: null as PolarData | null };
    const b = activeState.boat;
    // Add 2 friendly pacing bots in Solo mode for reference
    const elapsedH = Math.max(0, (activeState.simTimeMs - activeState.simStartMs) / 3600_000);
    const botNames = ["Voilier Repère Nord", "Voilier Repère Sud"];
    const bots: Boat[] = botNames.map((name, idx) => {
      const sLat = activeRace.start.lat + (idx === 0 ? 0.05 : -0.05);
      const sLon = activeRace.start.lon + (idx === 0 ? 0.04 : -0.04);
      const cp = activeRace.checkpoints[0];
      const brg = bearingDeg(sLat, sLon, cp.lat, cp.lon);
      const [lat, lon] = moveGeodesic(sLat, sLon, brg, Math.min(80, elapsedH * (idx === 0 ? 11 : 9.5)));
      return {
        id: -(idx + 1),
        user_id: null,
        is_bot: true,
        race_id: activeRace.id,
        name,
        lat,
        lon,
        heading: Number(brg.toFixed(1)),
        mode: "HDG",
        target_value: Number(brg.toFixed(1)),
        sail_mode: "AUTO",
        current_sail: "GENNAKER",
        sail_penalty_until: null,
        speed: idx === 0 ? 11 : 9.5,
        tws: b.tws,
        twd: b.twd,
        twa: 90,
        is_grounded: false,
        next_checkpoint_idx: 0,
        dtf_nm: computeDtfNm(lat, lon, activeRace.checkpoints, 0),
        last_update: b.last_update,
        finish_time: null,
        rank: null,
      };
    });

    const all = [b, ...bots].sort((x, y) => {
      if (x.next_checkpoint_idx !== y.next_checkpoint_idx) return y.next_checkpoint_idx - x.next_checkpoint_idx;
      return x.dtf_nm - y.dtf_nm;
    });
    all.forEach((item, i) => (item.rank = i + 1));

    const proj = computeProjection24h(
      b.lat,
      b.lon,
      b.mode,
      b.target_value,
      activeRace.boat_class,
      [],
      activeState.routeWaypoints || []
    );
    const pol = computePolarData(activeRace.boat_class, b.tws, b.twa, b.speed);
    return { fleet: all, projection: proj, polar: pol };
  }, [activeState, activeRace]);

  return {
    soloMap,
    activeRace,
    activeState,
    routeWaypoints: activeState?.routeWaypoints || [],
    fleet,
    projection,
    polar,
    startOrResumeSolo,
    stopSoloRace,
    updateControl,
    addRouteWaypoint,
    removeLastRouteWaypoint,
    removeRouteWaypoint,
    clearRouteWaypoints,
    togglePause,
    setSpeedMultiplier,
    fastForward30m,
  };
}
