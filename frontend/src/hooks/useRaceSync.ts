import { useCallback, useEffect, useRef, useState } from "react";
import { boatsApi, racesApi } from "../services/api";
import type { PolarData, ProjectionPoint, RaceDetail, RaceSummary, User } from "../types";

export function useRaceSync(user: User | null) {
  const [races, setRaces] = useState<RaceSummary[]>([]);
  const [activeRaceId, setActiveRaceId] = useState<number | null>(null);
  const [raceDetail, setRaceDetail] = useState<RaceDetail | null>(null);
  const [projection, setProjection] = useState<ProjectionPoint[]>([]);
  const [polar, setPolar] = useState<PolarData | null>(null);
  const [loadingRace, setLoadingRace] = useState(false);

  const activeRaceIdRef = useRef<number | null>(activeRaceId);
  activeRaceIdRef.current = activeRaceId;

  const refreshRaces = useCallback(async () => {
    if (!user) return [];
    const list = await racesApi.list();
    setRaces(list);
    return list;
  }, [user]);

  const refreshActiveRace = useCallback(async (raceId?: number) => {
    const id = raceId ?? activeRaceIdRef.current;
    if (!id) return;
    try {
      const detail = await racesApi.detail(id);
      setRaceDetail(detail);
      if (detail.my_boat) {
        const [projRes, polarRes] = await Promise.all([
          boatsApi.projection(detail.my_boat.id, 24),
          boatsApi.polar(detail.my_boat.id),
        ]);
        setProjection(projRes.points);
        setPolar(polarRes);
      } else {
        setProjection([]);
        setPolar(null);
      }
    } catch {
      // Keep last good state on transient error
    }
  }, []);

  // Initial load on user login: auto-resume last_race_id for cross-device continuity
  useEffect(() => {
    if (!user) {
      setRaces([]);
      setActiveRaceId(null);
      setRaceDetail(null);
      setProjection([]);
      setPolar(null);
      return;
    }

    let cancelled = false;
    setLoadingRace(true);
    refreshRaces()
      .then((list) => {
        if (cancelled || list.length === 0) return;
        const preferred =
          (user.last_race_id && list.find((r) => r.id === user.last_race_id)) ||
          list.find((r) => r.joined) ||
          list[0];
        setActiveRaceId(preferred.id);
        return refreshActiveRace(preferred.id);
      })
      .finally(() => {
        if (!cancelled) setLoadingRace(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, refreshRaces, refreshActiveRace]);

  // Periodic polling (every 5s) + immediate re-sync on visibilitychange / window focus
  useEffect(() => {
    if (!user || !activeRaceId) return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshActiveRace(activeRaceId);
      }
    }, 5000);

    const handleResume = () => {
      if (document.visibilityState === "visible") {
        void refreshActiveRace(activeRaceId);
      }
    };

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("focus", handleResume);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("focus", handleResume);
    };
  }, [user, activeRaceId, refreshActiveRace]);

  const selectRace = useCallback(
    async (raceId: number) => {
      setLoadingRace(true);
      setActiveRaceId(raceId);
      try {
        await refreshActiveRace(raceId);
      } finally {
        setLoadingRace(false);
      }
    },
    [refreshActiveRace]
  );

  const joinRace = useCallback(
    async (raceId: number) => {
      await racesApi.join(raceId);
      await refreshRaces();
      await selectRace(raceId);
    },
    [refreshRaces, selectRace]
  );

  return {
    races,
    activeRaceId,
    raceDetail,
    projection,
    polar,
    loadingRace,
    selectRace,
    joinRace,
    refreshActiveRace,
    refreshRaces,
  };
}
