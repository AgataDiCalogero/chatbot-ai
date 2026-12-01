/** Risposta di GET /api/health, usata anche dal frontend per "svegliare" il backend. */
export interface HealthResponse {
  status: 'ok' | 'degraded';
  db: 'up' | 'down';
}
