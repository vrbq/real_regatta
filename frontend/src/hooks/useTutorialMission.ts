import { useCallback, useEffect, useMemo, useState } from "react";
import {
  computePolarData,
  computeSignedTwa,
  headingFromTwa,
  moveGeodesic,
  normalizeAngle,
  polarSpeed,
} from "../engine/sailing";
import {
  computeTutorialWindAt,
  createInitialTutorialBoat,
  getTutorialWindGrid,
  stepTutorialBoat,
  TUTORIAL_RACE,
  TUTORIAL_STEPS,
} from "../engine/tutorialMission";
import type { Boat, PolarData, ProjectionPoint, TrackPoint } from "../types";

export function useTutorialMission(active: boolean) {
  const [boat, setBoat] = useState<Boat>(() => createInitialTutorialBoat());
  const [track, setTrack] = useState<TrackPoint[]>(() => {
    const b = createInitialTutorialBoat();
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
  const [stepIndex, setStepIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(120);
  const [sailChangedOnce, setSailChangedOnce] = useState(false);

  const resetMission = useCallback(() => {
    const fresh = createInitialTutorialBoat();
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
    setStepIndex(0);
    setPaused(false);
    setSpeedMultiplier(120);
    setSailChangedOnce(false);
  }, []);

  // Advance boat every 1s in real time when active & not paused
  useEffect(() => {
    if (!active || paused) return;
    const id = window.setInterval(() => {
      setBoat((prev) => {
        if (prev.finish_time) return prev;
        const next = stepTutorialBoat(prev, speedMultiplier);
        setTrack((tp) => {
          const last = tp[tp.length - 1];
          if (!last || Math.hypot(next.lat - last.lat, next.lon - last.lon) > 0.015) {
            return [
              ...tp.slice(-240),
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
    }, 1000);
    return () => window.clearInterval(id);
  }, [active, paused, speedMultiplier]);

  // Auto-advance interactive tutorial objectives
  useEffect(() => {
    if (!active) return;
    if (stepIndex === 0 && Math.abs(boat.twa) >= 40 && boat.speed >= 4.5) {
      setStepIndex(1);
    } else if (stepIndex === 1 && sailChangedOnce) {
      setStepIndex(2);
    } else if (stepIndex === 2 && boat.mode === "TWA") {
      setStepIndex(3);
    } else if (stepIndex === 3 && (boat.next_checkpoint_idx >= 1 || boat.tws >= 16)) {
      setStepIndex(4);
    } else if (stepIndex === 4 && boat.next_checkpoint_idx >= 2) {
      setStepIndex(5);
    }
  }, [active, stepIndex, boat, sailChangedOnce]);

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

        let penaltyUntil = prev.sail_penalty_until;
        if (payload.current_sail && payload.current_sail !== prev.current_sail) {
          penaltyUntil = new Date(Date.now() + 15_000).toISOString();
          setSailChangedOnce(true);
        } else if (payload.sail_mode === "MANUAL") {
          setSailChangedOnce(true);
        }

        let speed = polarSpeed(TUTORIAL_RACE.boat_class, Math.abs(signedTwa), wind.tws);
        if (penaltyUntil && new Date(penaltyUntil).getTime() > Date.now()) {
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
      let cur = prev;
      const added: TrackPoint[] = [];
      for (let i = 0; i < 6; i++) {
        cur = stepTutorialBoat(cur, 300); // 6 x 5 min = 30 min simulated
        added.push({
          id: Date.now() + i,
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
      setTrack((tp) => [...tp.slice(-240), ...added]);
      return cur;
    });
  }, []);

  const skipStep = useCallback(() => {
    setStepIndex((s) => Math.min(TUTORIAL_STEPS.length - 1, s + 1));
  }, []);

  const projection: ProjectionPoint[] = useMemo(() => {
    if (!active) return [];
    const pts: ProjectionPoint[] = [
      {
        timestamp: new Date().toISOString(),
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
      const bsp = polarSpeed(
        TUTORIAL_RACE.boat_class,
        Math.abs(computeSignedTwa(hdg, w.twd)),
        w.tws
      );
      const [nLat, nLon] = moveGeodesic(cLat, cLon, hdg, bsp * 0.5);
      cLat = nLat;
      cLon = nLon;
      pts.push({
        timestamp: new Date(Date.now() + s * 1800_000).toISOString(),
        offset_hours: s * 0.5,
        lat: Number(cLat.toFixed(5)),
        lon: Number(cLon.toFixed(5)),
        speed: Number(bsp.toFixed(2)),
        heading: Number(hdg.toFixed(1)),
        grounded: false,
      });
    }
    return pts;
  }, [active, boat.lat, boat.lon, boat.mode, boat.target_value, boat.speed, boat.heading]);

  const polar: PolarData = useMemo(
    () => computePolarData(TUTORIAL_RACE.boat_class, boat.tws, boat.twa, boat.speed),
    [boat.tws, boat.twa, boat.speed]
  );

  const windZone = useMemo(
    () => computeTutorialWindAt(boat.lat, boat.lon).zone,
    [boat.lat, boat.lon]
  );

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
