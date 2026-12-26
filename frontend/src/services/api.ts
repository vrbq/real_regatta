import type {
  AuthResponse,
  Boat,
  HealthResponse,
  PolarData,
  ProjectionPoint,
  RaceDetail,
  RaceSummary,
  ScheduledOrder,
  User,
  WeatherGrid,
  WeatherPoint,
} from "../types";

const TOKEN_STORAGE_KEY = "offshore2d_jwt";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in private mode
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    let detail = `Erreur HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") {
        detail = body.detail;
      }
    } catch {
      // keep fallback detail
    }
    if (response.status === 401) {
      setStoredToken(null);
    }
    throw new ApiError(detail, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const authApi = {
  register: (username: string, pin: string) =>
    apiFetch<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, pin }),
    }),
  login: (username: string, pin: string) =>
    apiFetch<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, pin }),
    }),
  me: () => apiFetch<User>("/api/auth/me"),
  updateLastRace: (last_race_id: number | null) =>
    apiFetch<User>("/api/auth/me/last-race", {
      method: "PATCH",
      body: JSON.stringify({ last_race_id }),
    }),
  health: () => apiFetch<HealthResponse>("/api/health"),
};

export const weatherApi = {
  getPoint: (lat: number, lon: number, offsetHours = 0) =>
    apiFetch<WeatherPoint>(
      `/api/weather/point?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&offset_hours=${encodeURIComponent(offsetHours)}`
    ),
  getGrid: (
    minLat: number,
    maxLat: number,
    minLon: number,
    maxLon: number,
    offsetHours = 0,
    nx = 24,
    ny = 18
  ) =>
    apiFetch<WeatherGrid>(
      `/api/weather/grid?min_lat=${minLat.toFixed(3)}&max_lat=${maxLat.toFixed(3)}&min_lon=${minLon.toFixed(3)}&max_lon=${maxLon.toFixed(3)}&offset_hours=${offsetHours}&nx=${nx}&ny=${ny}`
    ),
  getHistoricalPoint: (lat: number, lon: number, timestampIso: string) =>
    apiFetch<WeatherPoint>(
      `/api/weather/historical-point?lat=${encodeURIComponent(lat.toFixed(3))}&lon=${encodeURIComponent(lon.toFixed(3))}&timestamp=${encodeURIComponent(timestampIso)}`
    ),
  getHistoricalGrid: (
    minLat: number,
    maxLat: number,
    minLon: number,
    maxLon: number,
    timestampIso: string,
    nx = 24,
    ny = 18
  ) =>
    apiFetch<WeatherGrid>(
      `/api/weather/historical-grid?min_lat=${minLat.toFixed(3)}&max_lat=${maxLat.toFixed(3)}&min_lon=${minLon.toFixed(3)}&max_lon=${maxLon.toFixed(3)}&timestamp=${encodeURIComponent(timestampIso)}&nx=${nx}&ny=${ny}`
    ),
};

export const racesApi = {
  list: () => apiFetch<RaceSummary[]>("/api/races"),
  detail: (raceId: number) => apiFetch<RaceDetail>(`/api/races/${raceId}`),
  join: (raceId: number) => apiFetch<Boat>(`/api/races/${raceId}/join`, { method: "POST" }),
  setTimeScale: (raceId: number, timeScale: number) =>
    apiFetch<{ id: number; time_scale: number }>(`/api/races/${raceId}/time-scale`, {
      method: "PATCH",
      body: JSON.stringify({ time_scale: timeScale }),
    }),
};

export const boatsApi = {
  control: (
    boatId: number,
    payload: {
      mode?: "HDG" | "TWA";
      target_value?: number;
      sail_mode?: "AUTO" | "MANUAL";
      current_sail?: Boat["current_sail"];
    }
  ) =>
    apiFetch<Boat>(`/api/boats/${boatId}/control`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  projection: (boatId: number, hours = 24) =>
    apiFetch<{ boat_id: number; hours: number; points: ProjectionPoint[] }>(
      `/api/boats/${boatId}/projection?hours=${hours}`
    ),
  polar: (boatId: number) => apiFetch<PolarData>(`/api/boats/${boatId}/polar`),
  createOrder: (
    boatId: number,
    payload: {
      order_type: "TIME" | "WAYPOINT";
      execute_at?: string;
      waypoint_lat?: number;
      waypoint_lon?: number;
      mode: "HDG" | "TWA";
      target_value: number;
    }
  ) =>
    apiFetch<ScheduledOrder>(`/api/boats/${boatId}/orders`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteOrder: (boatId: number, orderId: number) =>
    apiFetch<void>(`/api/boats/${boatId}/orders/${orderId}`, { method: "DELETE" }),
};
