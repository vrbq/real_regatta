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
