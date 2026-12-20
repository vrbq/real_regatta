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
