import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User as FirebaseUser } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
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
import type { Boat, PolarData, ProjectionPoint, RaceSummary, ScheduledOrder, TrackPoint } from "../types";

interface FsBoatDoc {
  ownerId: string;
  raceSlug: string;
  name: string;
  lat: number;
  lon: number;
  heading: number;
  mode: "HDG" | "TWA";
  targetValue: number;
  sailMode: "AUTO" | "MANUAL";
  currentSail: Boat["current_sail"];
  sailPenaltyUntil: number;
  speed: number;
  tws: number;
  twd: number;
  twa: number;
  isGrounded: boolean;
  nextCheckpointIdx: number;
  dtfNm: number;
  finishTime: number;
  updatedAt: number;
  track?: { lat: number; lon: number; ts: number }[];
}

interface FsOrderDoc {
  ownerId: string;
  boatId: string;
  raceSlug: string;
  orderType: "TIME" | "WAYPOINT";
  executeAt: number;
  waypointLat: number;
  waypointLon: number;
  mode: "HDG" | "TWA";
  targetValue: number;
  executed: boolean;
  createdAt: number;
}

function makeBotBoats(race: RaceConfig, tickSeed: number): Boat[] {
  const names = ["Bot Mistral", "Bot Alizé", "Bot Sirocco"];
  return names.map((name, idx) => {
    const startLat = race.start.lat + (idx - 1) * 0.04;
    const startLon = race.start.lon + (idx - 1) * 0.04;
    const cp = race.checkpoints[0];
    const brg = bearingDeg(startLat, startLon, cp.lat, cp.lon);
    const wind = computeWindAt(startLat, startLon, 0);
    const signedTwa = computeSignedTwa(brg, wind.twd);
    const speed = polarSpeed(race.boat_class, Math.abs(signedTwa), wind.tws);
    // Slight deterministic motion along course so bots feel alive
    const movedNm = Math.min(25, ((tickSeed % 120) * 0.12 + idx * 1.5) * (race.time_scale / 10));
    const [lat, lon] = moveGeodesic(startLat, startLon, brg, movedNm);
    return {
      id: -(race.id * 10 + idx + 1),
      user_id: null,
      is_bot: true,
      race_id: race.id,
      name,
      lat,
      lon,
      heading: Number(brg.toFixed(1)),
      mode: "HDG",
      target_value: Number(brg.toFixed(1)),
      sail_mode: "AUTO",
      current_sail: bestSailFor(Math.abs(signedTwa), wind.tws),
      sail_penalty_until: null,
      speed: Number(speed.toFixed(1)),
      tws: wind.tws,
      twd: wind.twd,
      twa: Number(signedTwa.toFixed(1)),
      is_grounded: false,
      next_checkpoint_idx: 0,
      dtf_nm: computeDtfNm(lat, lon, race.checkpoints, 0),
      last_update: new Date().toISOString(),
      finish_time: null,
      rank: null,
    };
  });
}

export function useFirestoreRace(
  user: FirebaseUser | null,
  ensureSignedIn: () => Promise<FirebaseUser | null>
) {
  const [activeRaceId, setActiveRaceId] = useState<number>(RACES[0].id);
  const [raceBoats, setRaceBoats] = useState<(FsBoatDoc & { docId: string })[]>([]);
  const [myOrdersRaw, setMyOrdersRaw] = useState<(FsOrderDoc & { docId: string })[]>([]);
  const [joinedSlugs, setJoinedSlugs] = useState<Set<string>>(new Set());
  const [botTick, setBotTick] = useState(0);

  const activeRace = useMemo(
    () => RACES.find((r) => r.id === activeRaceId) || RACES[0],
    [activeRaceId]
  );

  // Animate bots gently every 5s
  useEffect(() => {
    const id = window.setInterval(() => setBotTick((t) => t + 1), 5000);
    return () => window.clearInterval(id);
  }, []);

  // Firestore real-time listeners — strictly gated on authenticated user
  useEffect(() => {
    if (!user) {
      setRaceBoats([]);
      setMyOrdersRaw([]);
      setJoinedSlugs(new Set());
      return;
    }

    const unsubs: Unsubscribe[] = [];

    // 1. Listen to boats in the active race (for live fleet & leaderboard + cross-device sync)
    const boatsQ = query(
      collection(db, "boats"),
      where("raceSlug", "==", activeRace.slug)
    );
    unsubs.push(
      onSnapshot(
        boatsQ,
        (snap) => {
          const docs = snap.docs.map((d) => ({
            docId: d.id,
            ...(d.data() as FsBoatDoc),
          }));
          setRaceBoats(docs);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "boats")
      )
    );

    // 2. Listen to all boats owned by current user across races (for joined badges)
    const myBoatsQ = query(
      collection(db, "boats"),
      where("ownerId", "==", user.uid)
    );
    unsubs.push(
      onSnapshot(
        myBoatsQ,
        (snap) => {
          const slugs = new Set<string>();
          snap.docs.forEach((d) => {
            const data = d.data() as FsBoatDoc;
            if (data.raceSlug) slugs.add(data.raceSlug);
          });
          setJoinedSlugs(slugs);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "boats")
      )
    );

    // 3. Listen to current user's scheduled orders in active race
    const ordersQ = query(
      collection(db, "orders"),
      where("ownerId", "==", user.uid),
      where("raceSlug", "==", activeRace.slug)
    );
    unsubs.push(
      onSnapshot(
        ordersQ,
        (snap) => {
          const docs = snap.docs
            .map((d) => ({ docId: d.id, ...(d.data() as FsOrderDoc) }))
            .sort((a, b) => a.createdAt - b.createdAt);
          setMyOrdersRaw(docs);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, "orders")
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, activeRace.slug]);

  const myBoatDoc = useMemo(
    () => (user ? raceBoats.find((b) => b.ownerId === user.uid) || null : null),
    [raceBoats, user]
  );

  // Simulation tick for the signed-in user's active boat (persisted to Firestore every 6s)
  const myBoatDocRef = useRef(myBoatDoc);
  myBoatDocRef.current = myBoatDoc;
  const myOrdersRef = useRef(myOrdersRaw);
  myOrdersRef.current = myOrdersRaw;

  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const b = myBoatDocRef.current;
      if (!b || b.finishTime > 0) return;

      const nowMs = Date.now();
      const realDt = Math.max(0, (nowMs - b.updatedAt) / 1000);
      if (realDt < 4) return;
      // Online multiplayer races run at real-time x1
      const dtSim = Math.min(realDt, 1800);

      let mode = b.mode;
      let targetValue = b.targetValue;

      // Check pending orders
      for (const ord of myOrdersRef.current) {
        if (ord.executed) continue;
        let trigger = false;
        if (ord.orderType === "TIME" && ord.executeAt > 0 && nowMs >= ord.executeAt) {
          trigger = true;
        } else if (ord.orderType === "WAYPOINT" && distanceNm(b.lat, b.lon, ord.waypointLat, ord.waypointLon) <= 3) {
          trigger = true;
        }
        if (trigger) {
          mode = ord.mode;
          targetValue = ord.targetValue;
          try {
            await updateDoc(doc(db, "orders", ord.docId), { executed: true });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `orders/${ord.docId}`);
          }
        }
      }

      const wind = computeWindAt(b.lat, b.lon, 0);
      const heading = mode === "TWA" ? headingFromTwa(wind.twd, targetValue) : normalizeAngle(targetValue);
      const signedTwa = computeSignedTwa(heading, wind.twd);
      const absTwa = Math.abs(signedTwa);
      const sail = b.sailMode === "AUTO" ? bestSailFor(absTwa, wind.tws) : b.currentSail;
      let penaltyUntil = b.sailPenaltyUntil || 0;
      if (sail !== b.currentSail) {
        penaltyUntil = nowMs + 300_000;
      }
      let speed =
        polarSpeed(activeRace.boat_class, absTwa, wind.tws) *
        sailEfficiency(sail, absTwa, wind.tws);
      if (penaltyUntil > nowMs) speed *= 0.7;

      let [nextLat, nextLon] = moveGeodesic(b.lat, b.lon, heading, speed * (dtSim / 3600));
      let isGrounded = false;
      if (activeRace.slug === "tour-du-monde" && isInsideIceZone(nextLat, nextLon)) {
        isGrounded = true;
        nextLat = getIceLimitLat(nextLon) + 0.05;
        speed = Number((speed * 0.1).toFixed(2));
      }
      let nextIdx = b.nextCheckpointIdx;
      let finishTime = b.finishTime || 0;
      if (nextIdx < activeRace.checkpoints.length) {
        const cp = activeRace.checkpoints[nextIdx];
        if (distanceNm(nextLat, nextLon, cp.lat, cp.lon) <= cp.radius_nm) {
          nextIdx += 1;
          if (nextIdx >= activeRace.checkpoints.length) {
            finishTime = nowMs;
          }
        }
      }
      const dtfNm = computeDtfNm(nextLat, nextLon, activeRace.checkpoints, nextIdx);
      const prevTrack = b.track || [];
      const lastPt = prevTrack[prevTrack.length - 1];
      const nextTrack =
        !lastPt || distanceNm(lastPt.lat, lastPt.lon, nextLat, nextLon) >= 0.4
          ? [...prevTrack.slice(-149), { lat: Number(nextLat.toFixed(5)), lon: Number(nextLon.toFixed(5)), ts: nowMs }]
          : prevTrack;

      try {
        await updateDoc(doc(db, "boats", b.docId), {
          lat: Number(nextLat.toFixed(5)),
          lon: Number(nextLon.toFixed(5)),
          heading: Number(heading.toFixed(1)),
          mode,
          targetValue: Number(targetValue.toFixed(1)),
          currentSail: sail,
          sailPenaltyUntil: penaltyUntil,
          speed: Number(speed.toFixed(2)),
          tws: wind.tws,
          twd: wind.twd,
          twa: Number(signedTwa.toFixed(1)),
          isGrounded,
          nextCheckpointIdx: nextIdx,
          dtfNm,
          finishTime,
          updatedAt: nowMs,
          track: nextTrack,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `boats/${b.docId}`);
      }
    }, 6000);
    return () => window.clearInterval(interval);
  }, [user, activeRace]);

  // Convert Firestore docs + bots into unified UI models
  const { fleet, myBoat, myTrack, myOrders, projection, polar } = useMemo(() => {
    const humanBoats: Boat[] = raceBoats.map((b, i) => ({
      id: i + 1,
      user_id: b.ownerId === user?.uid ? 1 : 2,
      is_bot: false,
      race_id: activeRace.id,
      name: b.name,
      lat: b.lat,
      lon: b.lon,
      heading: b.heading,
      mode: b.mode,
      target_value: b.targetValue,
      sail_mode: b.sailMode,
      current_sail: b.currentSail,
      sail_penalty_until: b.sailPenaltyUntil ? new Date(b.sailPenaltyUntil).toISOString() : null,
      speed: b.speed,
      tws: b.tws,
      twd: b.twd,
      twa: b.twa,
      is_grounded: b.isGrounded,
      next_checkpoint_idx: b.nextCheckpointIdx,
      dtf_nm: b.dtfNm,
      last_update: new Date(b.updatedAt).toISOString(),
      finish_time: b.finishTime ? new Date(b.finishTime).toISOString() : null,
      rank: null,
    }));

    const bots = makeBotBoats(activeRace, botTick);
    const all = [...humanBoats, ...bots].sort((a, b) => {
      if (a.finish_time && b.finish_time) return a.finish_time.localeCompare(b.finish_time);
      if (a.finish_time) return -1;
      if (b.finish_time) return 1;
      if (a.next_checkpoint_idx !== b.next_checkpoint_idx) {
        return b.next_checkpoint_idx - a.next_checkpoint_idx;
      }
      return a.dtf_nm - b.dtf_nm;
    });
    all.forEach((b, idx) => {
      b.rank = idx + 1;
    });

    const mine = all.find((b) => !b.is_bot && b.user_id === 1) || null;
    const track: TrackPoint[] = (myBoatDoc?.track || []).map((p, idx) => ({
      id: idx + 1,
      timestamp: new Date(p.ts).toISOString(),
      lat: p.lat,
      lon: p.lon,
      speed: mine?.speed || 0,
      tws: mine?.tws || 0,
      twa: mine?.twa || 0,
      heading: mine?.heading || 0,
    }));

    const orders: ScheduledOrder[] = myOrdersRaw.map((o, idx) => ({
      id: idx + 1,
      boat_id: mine?.id || 1,
      order_type: o.orderType,
      execute_at: o.executeAt ? new Date(o.executeAt).toISOString() : null,
      waypoint_lat: o.orderType === "WAYPOINT" ? o.waypointLat : null,
      waypoint_lon: o.orderType === "WAYPOINT" ? o.waypointLon : null,
      mode: o.mode,
      target_value: o.targetValue,
      executed: o.executed,
      created_at: new Date(o.createdAt).toISOString(),
    }));

    const proj: ProjectionPoint[] = mine
      ? computeProjection24h(mine.lat, mine.lon, mine.mode, mine.target_value, activeRace.boat_class, orders)
      : [];

    const pol: PolarData | null = mine
      ? computePolarData(activeRace.boat_class, mine.tws, mine.twa, mine.speed)
      : null;

    return { fleet: all, myBoat: mine, myTrack: track, myOrders: orders, projection: proj, polar: pol };
  }, [raceBoats, myBoatDoc, myOrdersRaw, activeRace, botTick, user]);

  const races: RaceSummary[] = useMemo(
    () =>
      RACES.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        description: r.description,
        boat_class: r.boat_class,
        time_scale: r.time_scale,
        status: "active",
        boat_count: 3 + (r.slug === activeRace.slug ? raceBoats.length : joinedSlugs.has(r.slug) ? 1 : 0),
        joined: joinedSlugs.has(r.slug),
        user_boat_id: joinedSlugs.has(r.slug) ? 1 : null,
      })),
    [activeRace.slug, raceBoats.length, joinedSlugs]
  );

  const joinRace = useCallback(
    async (raceId: number) => {
      const signedUser = user || (await ensureSignedIn());
      if (!signedUser) return;
      const targetRace = RACES.find((r) => r.id === raceId) || activeRace;
      setActiveRaceId(targetRace.id);

      const boatDocId = `${targetRace.slug}__${signedUser.uid}`;
      const nowMs = Date.now();
      const wind = computeWindAt(targetRace.start.lat, targetRace.start.lon, 0);
      const signedTwa = computeSignedTwa(targetRace.start.heading, wind.twd);
      const speed = polarSpeed(targetRace.boat_class, Math.abs(signedTwa), wind.tws);

      const docData: FsBoatDoc = {
        ownerId: signedUser.uid,
        raceSlug: targetRace.slug,
        name: (signedUser.displayName || signedUser.email?.split("@")[0] || "Skipper").slice(0, 64),
        lat: targetRace.start.lat,
        lon: targetRace.start.lon,
        heading: targetRace.start.heading,
        mode: "HDG",
        targetValue: targetRace.start.heading,
        sailMode: "AUTO",
        currentSail: bestSailFor(Math.abs(signedTwa), wind.tws),
        sailPenaltyUntil: 0,
        speed: Number(speed.toFixed(2)),
        tws: wind.tws,
        twd: wind.twd,
        twa: Number(signedTwa.toFixed(1)),
        isGrounded: false,
        nextCheckpointIdx: 0,
        dtfNm: computeDtfNm(targetRace.start.lat, targetRace.start.lon, targetRace.checkpoints, 0),
        finishTime: 0,
        updatedAt: nowMs,
        track: [{ lat: targetRace.start.lat, lon: targetRace.start.lon, ts: nowMs }],
      };

      try {
        await setDoc(doc(db, "boats", boatDocId), docData, { merge: false });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `boats/${boatDocId}`);
      }
    },
    [user, ensureSignedIn, activeRace]
  );

  const updateControl = useCallback(
    async (payload: {
      mode?: "HDG" | "TWA";
      target_value?: number;
      sail_mode?: "AUTO" | "MANUAL";
      current_sail?: Boat["current_sail"];
    }) => {
      const signedUser = user || (await ensureSignedIn());
      if (!signedUser || !myBoatDoc) return;

      const mode = payload.mode ?? myBoatDoc.mode;
      const targetValue =
        payload.target_value !== undefined
          ? mode === "HDG"
            ? Number(normalizeAngle(payload.target_value).toFixed(1))
            : Number(Math.max(-180, Math.min(180, payload.target_value)).toFixed(1))
          : myBoatDoc.targetValue;

      const wind = computeWindAt(myBoatDoc.lat, myBoatDoc.lon, 0);
      const heading = mode === "TWA" ? headingFromTwa(wind.twd, targetValue) : normalizeAngle(targetValue);
      const signedTwa = computeSignedTwa(heading, wind.twd);
      const sailMode = payload.sail_mode ?? myBoatDoc.sailMode;
      const currentSail = payload.current_sail ?? myBoatDoc.currentSail;
      const sailPenaltyUntil =
        payload.current_sail && payload.current_sail !== myBoatDoc.currentSail
          ? Date.now() + 300_000
          : myBoatDoc.sailPenaltyUntil || 0;

      try {
        await updateDoc(doc(db, "boats", myBoatDoc.docId), {
          mode,
          targetValue,
          heading: Number(heading.toFixed(1)),
          twa: Number(signedTwa.toFixed(1)),
          sailMode,
          currentSail,
          sailPenaltyUntil,
          updatedAt: Date.now(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `boats/${myBoatDoc.docId}`);
      }
    },
    [user, ensureSignedIn, myBoatDoc]
  );

  const createOrder = useCallback(
    async (payload: {
      order_type: "TIME" | "WAYPOINT";
      execute_at?: string;
      waypoint_lat?: number;
      waypoint_lon?: number;
      mode: "HDG" | "TWA";
      target_value: number;
    }) => {
      const signedUser = user || (await ensureSignedIn());
      if (!signedUser || !myBoatDoc) return;

      const orderDoc: FsOrderDoc = {
        ownerId: signedUser.uid,
        boatId: myBoatDoc.docId,
        raceSlug: activeRace.slug,
        orderType: payload.order_type,
        executeAt: payload.execute_at ? new Date(payload.execute_at).getTime() : 0,
        waypointLat: payload.waypoint_lat ?? 0,
        waypointLon: payload.waypoint_lon ?? 0,
        mode: payload.mode,
        targetValue:
          payload.mode === "HDG"
            ? Number(normalizeAngle(payload.target_value).toFixed(1))
            : Number(Math.max(-180, Math.min(180, payload.target_value)).toFixed(1)),
        executed: false,
        createdAt: Date.now(),
      };
      try {
        await addDoc(collection(db, "orders"), orderDoc);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, "orders");
      }
    },
    [user, ensureSignedIn, myBoatDoc, activeRace.slug]
  );

  const deleteOrder = useCallback(
    async (orderIdxId: number) => {
      if (!user) return;
      const target = myOrdersRaw[orderIdxId - 1];
      if (!target) return;
      try {
        await deleteDoc(doc(db, "orders", target.docId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `orders/${target.docId}`);
      }
    },
    [user, myOrdersRaw]
  );

  const abandonRace = useCallback(
    async (raceId: number) => {
      if (!user) return;
      const targetRace = RACES.find((r) => r.id === raceId);
      if (!targetRace) return;
      const boatDocId = `${targetRace.slug}__${user.uid}`;
      try {
        await deleteDoc(doc(db, "boats", boatDocId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `boats/${boatDocId}`);
      }
      try {
        const ordersQ = query(
          collection(db, "orders"),
          where("ownerId", "==", user.uid),
          where("raceSlug", "==", targetRace.slug)
        );
        const snap = await getDocs(ordersQ);
        await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, "orders", d.id))));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, "orders");
      }
    },
    [user]
  );

  return {
    races,
    activeRace,
    activeRaceId,
    selectRace: setActiveRaceId,
    fleet,
    myBoat,
    myTrack,
    myOrders,
    projection,
    polar,
    joinRace,
    abandonRace,
    updateControl,
    createOrder,
    deleteOrder,
  };
}
