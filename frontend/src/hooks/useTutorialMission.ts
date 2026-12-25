import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computePolarData,
  computeSignedTwa,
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
  loadTutorialPlayerScores,
  saveTutorialPlayerScore,
  stepTutorialBoat,
  TUTORIAL_BENCHMARKS,
  TUTORIAL_RACE,
  TUTORIAL_STEPS,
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
  const [paused, setPaused] = useState(false);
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

  const elapsedMinutes = Math.max(0, Math.floor((simTimeMs - SIM_START_MS) / 60_000));

  // Save score once upon crossing the Ajaccio finish line
  useEffect(() => {
    if (boat.finish_time && !scoreSavedRef.current) {
      scoreSavedRef.current = true;
      const updated = saveTutorialPlayerScore(elapsedMinutes);
      setPlayerScores(updated);
    }
  }, [boat.finish_time, elapsedMinutes]);

  const resetMission = useCallback(() => {
    scoreSavedRef.current = false;
    setSimTimeMs(SIM_START_MS);
    simTimeRef.current = SIM_START_MS;
    const fresh = createInitialTutorialBoat(SIM_START_MS);
    setBoat(fresh);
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
    setPaused(false);
    setSpeedMultiplier(90);
    setManualSkipFloor(0);
  }, []);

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

        const next = stepTutorialBoat(prev, dtSimSec, nextSimMs);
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

        return {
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
      });
    },
    []
  );

  const fastForward30m = useCallback(() => {
    setBoat((prev) => {
      if (prev.finish_time) return prev;
      let cur = prev;
      let curMs = simTimeRef.current;
      const added: TrackPoint[] = [];
      for (let i = 0; i < 15; i++) {
        curMs += 120_000; // 15 x 2 min = 30 min simulated (fine steps so line crossing never overshoots)
        cur = stepTutorialBoat(cur, 120, curMs);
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
    for (let s = 1; s <= 24; s++) {
      const w = computeTutorialWindAt(cLat, cLon);
      const hdg =
        boat.mode === "TWA"
          ? headingFromTwa(w.twd, boat.target_value)
          : normalizeAngle(boat.target_value);
      const absTwa = Math.abs(computeSignedTwa(hdg, w.twd));
      const bsp =
        polarSpeed(TUTORIAL_RACE.boat_class, absTwa, w.tws) *
        sailEfficiency(boat.current_sail, absTwa, w.tws);
      const [nLat, nLon] = moveGeodesic(cLat, cLon, hdg, bsp * 0.5);
      cLat = nLat;
      cLon = nLon;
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
    (minLat: number, maxLat: number, minLon: number, maxLon: number) =>
      getTutorialWindGrid(minLat, maxLat, minLon, maxLon, 24, 18),
    []
  );

  return {
    boat,
    track,
    projection,
    polar,
    stepIndex,
    completed: boat.finish_time !== null,
    windZone,
    simTimeMs,
    elapsedMinutes,
    scoreboard,
    paused,
    speedMultiplier,
    togglePause: () => setPaused((p) => !p),
    setSpeedMultiplier,
    fastForward30m,
    skipStep,
    resetMission,
    updateControl,
    gridProvider,
  };
}
