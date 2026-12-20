export interface User {
  id: number;
  username: string;
  last_race_id: number | null;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: "bearer";
  user: User;
}

export interface HealthResponse {
  status: "ok";
  app: string;
  db: string;
  timestamp: string;
}

export interface WeatherPoint {
  lat: number;
  lon: number;
  timestamp: string;
  tws: number;
  twd: number;
  u: number;
  v: number;
  source: string;
}

export interface WeatherGrid {
  source: string;
  offset_hours: number;
  max_offset_hours: number;
  timestamp: string;
  min_lat: number;
  max_lat: number;
  min_lon: number;
  max_lon: number;
  nx: number;
  ny: number;
  u: number[][];
  v: number[][];
}

export interface RaceSummary {
  id: number;
  slug: string;
  name: string;
  description: string;
  boat_class: string;
  time_scale: number;
  status: string;
  boat_count: number;
  joined: boolean;
  user_boat_id: number | null;
}

export interface Checkpoint {
  name: string;
  type: "gate" | "finish" | string;
  lat: number;
  lon: number;
  radius_nm: number;
  line?: [[number, number], [number, number]];
}

export interface Boat {
  id: number;
  user_id: number | null;
  is_bot: boolean;
  race_id: number;
  name: string;
  lat: number;
  lon: number;
  heading: number;
  mode: "HDG" | "TWA";
  target_value: number;
  sail_mode: "AUTO" | "MANUAL";
  current_sail: "JIB" | "LIGHT_JIB" | "CODE_0" | "GENNAKER" | "SPI";
  sail_penalty_until: string | null;
  speed: number;
  tws: number;
  twd: number;
  twa: number;
  is_grounded: boolean;
  next_checkpoint_idx: number;
  dtf_nm: number;
  last_update: string;
  finish_time: string | null;
  rank: number | null;
}

export interface TrackPoint {
  id: number;
  timestamp: string;
  lat: number;
  lon: number;
  speed: number;
  tws: number;
  twa: number;
  heading: number;
}

export interface ScheduledOrder {
  id: number;
  boat_id: number;
  order_type: "TIME" | "WAYPOINT";
  execute_at: string | null;
  waypoint_lat: number | null;
  waypoint_lon: number | null;
  mode: "HDG" | "TWA";
  target_value: number;
  executed: boolean;
  created_at: string;
}

export interface RaceDetail {
  id: number;
  slug: string;
  name: string;
  description: string;
  boat_class: string;
  time_scale: number;
  status: string;
  bounds: { min_lat: number; max_lat: number; min_lon: number; max_lon: number };
  start: { lat: number; lon: number; heading: number };
  checkpoints: Checkpoint[];
  fleet: Boat[];
  my_boat: Boat | null;
  my_track: TrackPoint[];
  my_orders: ScheduledOrder[];
}

export interface ProjectionPoint {
  timestamp: string;
  offset_hours: number;
  lat: number;
  lon: number;
  speed: number;
  heading: number;
  grounded: boolean;
}

export interface PolarCurvePoint {
  twa: number;
  bsp: number;
}

export interface PolarData {
  boat_class: string;
  tws: number;
  current_twa: number;
  current_speed: number;
  curve: PolarCurvePoint[];
  vmg_upwind: { twa: number; bsp: number; vmg: number };
  vmg_downwind: { twa: number; bsp: number; vmg: number };
}
