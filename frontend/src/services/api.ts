import type { AuthResponse, HealthResponse, User, WeatherGrid, WeatherPoint } from "../types";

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
};
