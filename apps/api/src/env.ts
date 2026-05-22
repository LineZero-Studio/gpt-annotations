/**
 * Environment surface for the API. Parsed once at module load; downstream
 * code should consume `env`, not `process.env` directly.
 */

export interface Env {
  databaseUrl: string | null;
  allowedOrigins: string[];
  bodyCapBytes: number;
  rateLimitPerMinute: number;
}

const DEFAULT_BODY_CAP_BYTES = 4 * 1024 * 1024; // 4 MiB; bounds abusive clients
const DEFAULT_RATE_LIMIT_PER_MINUTE = 60;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const allowedOrigins = parseList(source["ALLOWED_ORIGINS"]);
  return {
    databaseUrl: source["DATABASE_URL"] ?? null,
    allowedOrigins: allowedOrigins.length > 0 ? allowedOrigins : defaultOrigins(),
    bodyCapBytes: parseInteger(source["BODY_CAP_BYTES"], DEFAULT_BODY_CAP_BYTES),
    rateLimitPerMinute: parseInteger(
      source["RATE_LIMIT_PER_MINUTE"],
      DEFAULT_RATE_LIMIT_PER_MINUTE,
    ),
  };
}

export const env: Env = loadEnv();

function parseList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function parseInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function defaultOrigins(): string[] {
  // Permissive defaults for local dev. Production must set ALLOWED_ORIGINS
  // explicitly (the deployed extension's chrome-extension://<id> origin).
  return [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
  ];
}
