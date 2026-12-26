import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RouteWaypoint } from "../engine/navigationTools";
import {
  bearingDeg,
  computePolarData,
  computeSignedTwa,
  distanceNm,
  headingFromTwa,
  moveGeodesic,
  normalizeAngle,
  polarSpeed,
  sailEfficiency,
} from "../engine/sailing";
import {
  computeTutorialWindAt,
  createInitialTutorialBoat,
  getTutorialWindGrid,
  isTutorialStepActionDone,
  loadTutorialPlayerScores,
  saveTutorialPlayerScore,
  stepTutorialBoat,
  TUTORIAL_BENCHMARKS,
  TUTORIAL_RACE,
  TUTORIAL_STEPS,
  type TutorialHighlightTarget,
  type TutorialScoreEntry,
} from "../engine/tutorialMission";
import type { Boat, PolarData, ProjectionPoint, TrackPoint } from "../types";

// Fixed tutorial start timestamp: Day 1 at 08:00 UTC
const SIM_START_MS = Date.UTC(2026, 5, 1, 8, 0, 0);

export function useTutorialMission(active: boolean) {
  const [simTimeMs, setSimTimeMs] = useState<number>(SIM_START_MS);
  const simTimeRef = useRef(simTimeMs);
  simTimeRef.current = simTimeMs;

  const [boat, setBoat] = useState<Boat>(() => createInitialTutorialBoat(SIM_START_MS));
  const [routeWaypoints, setRouteWaypoints] = useState<RouteWaypoint[]>([]);
  const routeWpsRef = useRef<RouteWaypoint[]>(routeWaypoints);
  routeWpsRef.current = routeWaypoints;

  const [track, setTrack] = useState<TrackPoint[]>(() => {
    const b = createInitialTutorialBoat(SIM_START_MS);
    return [
      {
        id: 1,
        timestamp: b.last_update,
        lat: b.lat,
        lon: b.lon,
        speed: b.speed,
        tws: b.tws,
        twa: b.twa,
        heading: b.heading,
      },
    ];
  });
  // Start in PAUSE on Step 1 so the player reads the didactic instruction & sees the highlighted wheel
  const [paused, setPaused] = useState(true);
  const [awaitingAction, setAwaitingAction] = useState(true);
  const awaitingActionRef = useRef(true);
  awaitingActionRef.current = awaitingAction;
  const [resumeToast, setResumeToast] = useState<string | null>(null);
  const [speedMultiplier, setSpeedMultiplier] = useState(90);
  const [manualSkipFloor, setManualSkipFloor] = useState(0);
  const [playerScores, setPlayerScores] = useState<TutorialScoreEntry[]>(() =>
    loadTutorialPlayerScores()
  );
  const scoreSavedRef = useRef(false);

  const stepIndex = Math.min(
    TUTORIAL_STEPS.length - 1,
    Math.max(boat.next_checkpoint_idx, manualSkipFloor)
  );
  const stepIndexRef = useRef(stepIndex);
  stepIndexRef.current = stepIndex;
  const lastPausedStepRef = useRef(0);

  const elapsedMinutes = Math.max(0, Math.floor((simTimeMs - SIM_START_MS) / 60_000));

  // Auto-pause whenever the player advances to a new step (passes a gate!)
  useEffect(() => {
    if (!active || boat.finish_time) return;
    if (stepIndex > lastPausedStepRef.current) {
      lastPausedStepRef.current = stepIndex;
      setPaused(true);
      setAwaitingAction(true);
      awaitingActionRef.current = true;
    }
  }, [active, stepIndex, boat.finish_time]);

  // Clear resume toast automatically after 3.5s
  useEffect(() => {
    if (!resumeToast) return;
    const t = window.setTimeout(() => setResumeToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [resumeToast]);

  // Save score once upon crossing the Ajaccio finish line
  useEffect(() => {
    if (boat.finish_time && !scoreSavedRef.current) {
      scoreSavedRef.current = true;
      setAwaitingAction(false);
      setPaused(false);
      const updated = saveTutorialPlayerScore(elapsedMinutes);
      setPlayerScores(updated);
    }
  }, [boat.finish_time, elapsedMinutes]);

  const resetMission = useCallback(() => {
    scoreSavedRef.current = false;
    lastPausedStepRef.current = 0;
    setSimTimeMs(SIM_START_MS);
    simTimeRef.current = SIM_START_MS;
    const fresh = createInitialTutorialBoat(SIM_START_MS);
    setBoat(fresh);
    setRouteWaypoints([]);
    routeWpsRef.current = [];
    setTrack([
      {
        id: 1,
        timestamp: fresh.last_update,
        lat: fresh.lat,
        lon: fresh.lon,
        speed: fresh.speed,
        tws: fresh.tws,
        twa: fresh.twa,
        heading: fresh.heading,
      },
    ]);
    setPaused(true);
    setAwaitingAction(true);
    awaitingActionRef.current = true;
    setResumeToast(null);
    setSpeedMultiplier(90);
    setManualSkipFloor(0);
  }, []);

  // Helper to apply chained route waypoints to a tutorial boat before stepping
  const steerWithWaypoints = (curBoat: Boat, wps: RouteWaypoint[]): { boat: Boat; wps: RouteWaypoint[] } => {
    if (wps.length === 0) return { boat: curBoat, wps };
    let idx = 0;
    while (idx < wps.length && distanceNm(curBoat.lat, curBoat.lon, wps[idx].lat, wps[idx].lon) <= 2.5) {
      idx++;
    }
    const remaining = idx > 0 ? wps.slice(idx) : wps;
    if (remaining.length === 0) return { boat: curBoat, wps: [] };
    const brg = Number(bearingDeg(curBoat.lat, curBoat.lon, remaining[0].lat, remaining[0].lon).toFixed(1));
    return {
      boat: { ...curBoat, mode: "HDG", target_value: brg },
      wps: remaining,
    };
  };

  // Smooth 5 FPS (200ms) simulation updates so boat glides visibly across every gate & finish line
  useEffect(() => {
    if (!active || paused) return;
    const tickMs = 200;
    const id = window.setInterval(() => {
      setBoat((prev) => {
        if (prev.finish_time) return prev;
        const dtSimSec = speedMultiplier * (tickMs / 1000);
        const nextSimMs = simTimeRef.current + dtSimSec * 1000;
        simTimeRef.current = nextSimMs;
        setSimTimeMs(nextSimMs);

        const guided = steerWithWaypoints(prev, routeWpsRef.current);
        const next = stepTutorialBoat(guided.boat, dtSimSec, nextSimMs);

        // Pop waypoint if we reached/crossed it on this step
        let finalWps = guided.wps;
        if (
          finalWps.length > 0 &&
          distanceNm(next.lat, next.lon, finalWps[0].lat, finalWps[0].lon) <=
            Math.max(2.5, next.speed * (dtSimSec / 3600) + 0.5)
        ) {
          finalWps = finalWps.slice(1);
        }
        if (finalWps !== routeWpsRef.current) {
          routeWpsRef.current = finalWps;
          setRouteWaypoints(finalWps);
        }

        setTrack((tp) => {
          const last = tp[tp.length - 1];
          if (!last || Math.hypot(next.lat - last.lat, next.lon - last.lon) > 0.01) {
            return [
              ...tp.slice(-260),
              {
                id: tp.length + 1,
                timestamp: next.last_update,
                lat: next.lat,
                lon: next.lon,
                speed: next.speed,
                tws: next.tws,
                twa: next.twa,
                heading: next.heading,
              },
            ];
          }
          return tp;
        });
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(id);
  }, [active, paused, speedMultiplier]);

  const updateControl = useCallback(
    async (payload: {
      mode?: "HDG" | "TWA";
      target_value?: number;
      sail_mode?: "AUTO" | "MANUAL";
      current_sail?: Boat["current_sail"];
    }) => {
      if (payload.mode !== undefined || payload.target_value !== undefined) {
        routeWpsRef.current = [];
        setRouteWaypoints([]);
      }
      setBoat((prev) => {
        const mode = payload.mode ?? prev.mode;
        const target =
          payload.target_value !== undefined
            ? mode === "HDG"
              ? Number(normalizeAngle(payload.target_value).toFixed(1))
              : Number(Math.max(-180, Math.min(180, payload.target_value)).toFixed(1))
            : prev.target_value;
        const wind = computeTutorialWindAt(prev.lat, prev.lon);
        const heading =
          mode === "TWA" ? headingFromTwa(wind.twd, target) : normalizeAngle(target);
        const signedTwa = computeSignedTwa(heading, wind.twd);
        const sailMode = payload.sail_mode ?? prev.sail_mode;
        const currentSail = payload.current_sail ?? prev.current_sail;

        const curSimMs = simTimeRef.current;
        let penaltyUntil = prev.sail_penalty_until;
        if (payload.current_sail && payload.current_sail !== prev.current_sail) {
          penaltyUntil = new Date(curSimMs + 300_000).toISOString();
        }

        let speed =
          polarSpeed(TUTORIAL_RACE.boat_class, Math.abs(signedTwa), wind.tws) *
          sailEfficiency(currentSail, Math.abs(signedTwa), wind.tws);
        if (penaltyUntil && new Date(penaltyUntil).getTime() > curSimMs) {
          speed *= 0.7;
        }

        const nextBoat: Boat = {
          ...prev,
          mode,
          target_value: target,
          heading: Number(heading.toFixed(1)),
          twa: Number(signedTwa.toFixed(1)),
          sail_mode: sailMode,
          current_sail: currentSail,
          sail_penalty_until: penaltyUntil,
          speed: Number(speed.toFixed(2)),
        };

        // Auto-resume in PLAY as soon as the player performs the expected pedagogical parameter change!
        const manualSailChanged = Boolean(payload.current_sail && payload.current_sail !== prev.current_sail);
        if (
          awaitingActionRef.current &&
          isTutorialStepActionDone(stepIndexRef.current, nextBoat, manualSailChanged)
        ) {
          awaitingActionRef.current = false;
          setAwaitingAction(false);
          setPaused(false);
          setResumeToast(TUTORIAL_STEPS[stepIndexRef.current]?.successMessage ?? "Navigation reprise !");
        }

        return nextBoat;
      });
    },
    []
  );

  const addRouteWaypoint = useCallback((lat: number, lon: number) => {
    setRouteWaypoints((prev) => {
      if (prev.length >= 12) return prev;
      const wp: RouteWaypoint = {
        id: `twp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        lat: Number(lat.toFixed(5)),
        lon: Number(lon.toFixed(5)),
      };
      const next = [...prev, wp];
      routeWpsRef.current = next;
      // Point boat immediately toward WP1
      const first = next[0];
      setBoat((b) => {
        const brg = Number(bearingDeg(b.lat, b.lon, first.lat, first.lon).toFixed(1));
        const wind = computeTutorialWindAt(b.lat, b.lon);
        const signedTwa = computeSignedTwa(brg, wind.twd);
        const speed =
          polarSpeed(TUTORIAL_RACE.boat_class, Math.abs(signedTwa), wind.tws) *
          sailEfficiency(b.current_sail, Math.abs(signedTwa), wind.tws);
        return {
          ...b,
          mode: "HDG",
          target_value: brg,
          heading: brg,
          twa: Number(signedTwa.toFixed(1)),
          speed: Number(speed.toFixed(2)),
        };
      });
      return next;
    });
  }, []);

  const removeLastRouteWaypoint = useCallback(() => {
    setRouteWaypoints((prev) => {
      const next = prev.slice(0, -1);
      routeWpsRef.current = next;
      return next;
    });
  }, []);

  const removeRouteWaypoint = useCallback((id: string) => {
    setRouteWaypoints((prev) => {
      const next = prev.filter((w) => w.id !== id);
      routeWpsRef.current = next;
      return next;
    });
  }, []);

  const clearRouteWaypoints = useCallback(() => {
    routeWpsRef.current = [];
    setRouteWaypoints([]);
  }, []);

  const fastForward30m = useCallback(() => {
    setBoat((prev) => {
      if (prev.finish_time) return prev;
      let cur = prev;
      let curWps = routeWpsRef.current;
      let curMs = simTimeRef.current;
      const added: TrackPoint[] = [];
      for (let i = 0; i < 15; i++) {
        curMs += 120_000; // 15 x 2 min = 30 min simulated
        const guided = steerWithWaypoints(cur, curWps);
        cur = stepTutorialBoat(guided.boat, 120, curMs);
        curWps = guided.wps;
        if (curWps.length > 0 && distanceNm(cur.lat, cur.lon, curWps[0].lat, curWps[0].lon) <= 2.5) {
          curWps = curWps.slice(1);
        }
        added.push({
          id: curMs + i,
          timestamp: cur.last_update,
          lat: cur.lat,
          lon: cur.lon,
          speed: cur.speed,
          tws: cur.tws,
          twa: cur.twa,
          heading: cur.heading,
        });
        if (cur.finish_time) break;
      }
      routeWpsRef.current = curWps;
      setRouteWaypoints(curWps);
      simTimeRef.current = curMs;
      setSimTimeMs(curMs);
      setTrack((tp) => [...tp.slice(-260), ...added]);
      return cur;
    });
  }, []);

  const skipStep = useCallback(() => {
    setManualSkipFloor((f) => Math.min(TUTORIAL_STEPS.length - 1, Math.max(f, stepIndex) + 1));
  }, [stepIndex]);

  const projection: ProjectionPoint[] = useMemo(() => {
    if (!active) return [];
    const pts: ProjectionPoint[] = [
      {
        timestamp: new Date(simTimeMs).toISOString(),
        offset_hours: 0,
        lat: boat.lat,
        lon: boat.lon,
        speed: boat.speed,
        heading: boat.heading,
        grounded: false,
      },
    ];
    let cLat = boat.lat;
    let cLon = boat.lon;
    let wpIdx = 0;
    let lastHdg = boat.heading;
    for (let s = 1; s <= 24; s++) {
      const w = computeTutorialWindAt(cLat, cLon);
      let hdg: number;
      if (wpIdx < routeWaypoints.length) {
        while (
          wpIdx < routeWaypoints.length &&
          distanceNm(cLat, cLon, routeWaypoints[wpIdx].lat, routeWaypoints[wpIdx].lon) <= 2.5
        ) {
          wpIdx++;
        }
        if (wpIdx < routeWaypoints.length) {
          hdg = bearingDeg(cLat, cLon, routeWaypoints[wpIdx].lat, routeWaypoints[wpIdx].lon);
          lastHdg = hdg;
        } else {
          hdg = lastHdg;
        }
      } else {
        hdg =
          boat.mode === "TWA"
            ? headingFromTwa(w.twd, boat.target_value)
            : normalizeAngle(boat.target_value);
        lastHdg = hdg;
      }
      const absTwa = Math.abs(computeSignedTwa(hdg, w.twd));
      const bsp =
        polarSpeed(TUTORIAL_RACE.boat_class, absTwa, w.tws) *
        sailEfficiency(boat.current_sail, absTwa, w.tws);
      const stepDist = bsp * 0.5;
      if (
        wpIdx < routeWaypoints.length &&
        distanceNm(cLat, cLon, routeWaypoints[wpIdx].lat, routeWaypoints[wpIdx].lon) <= stepDist
      ) {
        cLat = routeWaypoints[wpIdx].lat;
        cLon = routeWaypoints[wpIdx].lon;
        wpIdx++;
      } else {
        const [nLat, nLon] = moveGeodesic(cLat, cLon, hdg, stepDist);
        cLat = nLat;
        cLon = nLon;
      }
      pts.push({
        timestamp: new Date(simTimeMs + s * 1800_000).toISOString(),
        offset_hours: s * 0.5,
        lat: Number(cLat.toFixed(5)),
        lon: Number(cLon.toFixed(5)),
        speed: Number(bsp.toFixed(2)),
        heading: Number(hdg.toFixed(1)),
        grounded: false,
      });
    }
    return pts;
  }, [
    active,
    simTimeMs,
    boat.lat,
    boat.lon,
    boat.mode,
    boat.target_value,
    boat.current_sail,
    boat.speed,
    boat.heading,
    routeWaypoints,
  ]);

  const polar: PolarData = useMemo(
    () => computePolarData(TUTORIAL_RACE.boat_class, boat.tws, boat.twa, boat.speed),
    [boat.tws, boat.twa, boat.speed]
  );

  const windZone = useMemo(
    () => computeTutorialWindAt(boat.lat, boat.lon).zone,
    [boat.lat, boat.lon]
  );

  const scoreboard: TutorialScoreEntry[] = useMemo(() => {
    return [...TUTORIAL_BENCHMARKS, ...playerScores].sort((a, b) => a.minutes - b.minutes);
  }, [playerScores]);

  const gridProvider = useCallback(
    (minLat: number, maxLat: number, minLon: number, maxLon: number, offsetHours = 0) =>
      getTutorialWindGrid(minLat, maxLat, minLon, maxLon, 24, 18, offsetHours),
    []
  );

  const confirmStepAndResume = useCallback(() => {
    awaitingActionRef.current = false;
    setAwaitingAction(false);
    setPaused(false);
    setResumeToast(TUTORIAL_STEPS[stepIndexRef.current]?.successMessage ?? "Navigation reprise !");
  }, []);

  const currentStepDef = TUTORIAL_STEPS[Math.min(stepIndex, TUTORIAL_STEPS.length - 1)];
  const highlightTarget: TutorialHighlightTarget =
    active && awaitingAction && !boat.finish_time ? currentStepDef.highlightTarget : "none";
  const recommendedSail =
    active && awaitingAction && !boat.finish_time ? currentStepDef.recommendedSail : undefined;

  return {
    boat,
    track,
    routeWaypoints,
    projection,
    polar,
    stepIndex,
    completed: boat.finish_time !== null,
    windZone,
    simTimeMs,
    elapsedMinutes,
    scoreboard,
    paused,
    awaitingAction,
    highlightTarget,
    recommendedSail,
    resumeToast,
    speedMultiplier,
    togglePause: () => {
      setPaused((p) => {
        if (p) {
          awaitingActionRef.current = false;
          setAwaitingAction(false);
        }
        return !p;
      });
    },
    confirmStepAndResume,
    setSpeedMultiplier,
    fastForward30m,
    skipStep,
    resetMission,
    updateControl,
    addRouteWaypoint,
    removeLastRouteWaypoint,
    removeRouteWaypoint,
    clearRouteWaypoints,
    gridProvider,
  };
}
