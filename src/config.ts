// Runtime configuration, read from the environment and validated once at startup.
// Nothing here has a built-in secret or identity: every deployment supplies its
// own passkey, Tinybird token, host and datasource.

export interface TinybirdConfig {
  host: string;
  token: string;
  datasource: string;
  timeoutMs: number;
}

export interface Config {
  port: number;
  ingestPath: string;
  passkey: string;
  tinybird: TinybirdConfig;
}

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`missing required environment variable ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value !== undefined && value !== "" ? value : fallback;
}

function positiveInt(name: string, fallback: string): number {
  const raw = optional(name, fallback);
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`invalid ${name}: expected a positive integer, got ${JSON.stringify(raw)}`);
  }
  return n;
}

export function loadConfig(): Config {
  const port = positiveInt("PORT", "8080");
  if (port > 65535) throw new Error(`invalid PORT: ${port} is out of range`);

  return {
    port,
    // Default matches the path the Ecowitt station already posts to, so the
    // station config needs no change when pointing a second target here.
    ingestPath: optional("INGEST_PATH", "/api/weather/report"),
    passkey: required("WEATHER_PASSKEY"),
    tinybird: {
      host: optional("TINYBIRD_HOST", "https://api.tinybird.co").replace(/\/+$/, ""),
      token: required("TINYBIRD_TOKEN"),
      datasource: optional("TINYBIRD_DATASOURCE", "weather_radar"),
      timeoutMs: positiveInt("TINYBIRD_TIMEOUT_MS", "10000"),
    },
  };
}
