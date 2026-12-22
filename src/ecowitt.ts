// Ecowitt "customized server" protocol. The station POSTs
// application/x-www-form-urlencoded with imperial units; we convert to metric
// and build a typed, metric-only event. Fields the station did not send are null.

export interface WeatherEvent {
  timestamp: string; // ISO 8601 UTC, from the station's dateutc (receive time if absent)
  received_at: string; // ISO 8601 UTC, when this service accepted the report
  station_type: string | null;
  model: string | null;
  freq: string | null;
  interval_s: number | null;
  temp_c: number | null;
  temp_indoor_c: number | null;
  humidity: number | null;
  humidity_indoor: number | null;
  wind_dir: number | null;
  wind_dir_avg10m: number | null;
  wind_speed_ms: number | null;
  wind_gust_ms: number | null;
  max_daily_gust_ms: number | null;
  baro_rel_mmhg: number | null;
  baro_abs_mmhg: number | null;
  solar_radiation: number | null; // W/m², already metric
  uv_index: number | null;
  rain_rate_mm: number | null;
  rain_event_mm: number | null;
  rain_hourly_mm: number | null;
  rain_daily_mm: number | null;
  rain_weekly_mm: number | null;
  rain_monthly_mm: number | null;
  rain_yearly_mm: number | null;
  rain_total_mm: number | null;
  rain_24h_mm: number | null;
  rain_state: number | null;
  lightning_count: number | null;
  lightning_distance_km: number | null;
  lightning_time: number | null;
  ws90_cap_volt: number | null;
  ws90_batt_v: number | null;
  wh57_batt: number | null;
}

const fToC = (f: number | null): number | null => (f === null ? null : ((f - 32) * 5) / 9);
const mphToMs = (mph: number | null): number | null => (mph === null ? null : mph * 0.44704);
const inhgToMmhg = (inhg: number | null): number | null => (inhg === null ? null : inhg * 25.4);
const inToMm = (inch: number | null): number | null => (inch === null ? null : inch * 25.4);

function num(p: URLSearchParams, key: string): number | null {
  const raw = p.get(key);
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

// First of several aliases that is present. The station reports rain under
// either the tipping-bucket names or the piezo (haptic) names depending on model.
function first(p: URLSearchParams, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = num(p, key);
    if (value !== null) return value;
  }
  return null;
}

function str(p: URLSearchParams, key: string): string | null {
  const value = p.get(key);
  return value !== null && value.trim() !== "" ? value : null;
}

// Ecowitt dateutc is "YYYY-MM-DD HH:MM:SS" in UTC. Returns ISO 8601, falling back
// to the receive time when the field is absent, literally "now", or unparseable.
function parseTimestamp(raw: string | null, fallbackIso: string): string {
  if (raw === null) return fallbackIso;
  const value = raw.trim();
  if (value === "" || value.toLowerCase() === "now") return fallbackIso;
  const iso = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? fallbackIso : new Date(ms).toISOString();
}

export function parseReport(body: string, receivedAt: Date): WeatherEvent {
  const p = new URLSearchParams(body);
  const received = receivedAt.toISOString();
  return {
    timestamp: parseTimestamp(p.get("dateutc"), received),
    received_at: received,
    station_type: str(p, "stationtype"),
    model: str(p, "model"),
    freq: str(p, "freq"),
    interval_s: num(p, "interval"),
    temp_c: fToC(num(p, "tempf")),
    temp_indoor_c: fToC(num(p, "tempinf")),
    humidity: num(p, "humidity"),
    humidity_indoor: num(p, "humidityin"),
    wind_dir: num(p, "winddir"),
    wind_dir_avg10m: num(p, "winddir_avg10m"),
    wind_speed_ms: mphToMs(num(p, "windspeedmph")),
    wind_gust_ms: mphToMs(num(p, "windgustmph")),
    max_daily_gust_ms: mphToMs(num(p, "maxdailygust")),
    baro_rel_mmhg: inhgToMmhg(num(p, "baromrelin")),
    baro_abs_mmhg: inhgToMmhg(num(p, "baromabsin")),
    solar_radiation: num(p, "solarradiation"),
    uv_index: num(p, "uv"),
    rain_rate_mm: inToMm(first(p, "rainratein", "rrain_piezo")),
    rain_event_mm: inToMm(first(p, "eventrainin", "erain_piezo")),
    rain_hourly_mm: inToMm(first(p, "hourlyrainin", "hrain_piezo")),
    rain_daily_mm: inToMm(first(p, "dailyrainin", "drain_piezo")),
    rain_weekly_mm: inToMm(first(p, "weeklyrainin", "wrain_piezo")),
    rain_monthly_mm: inToMm(first(p, "monthlyrainin", "mrain_piezo")),
    rain_yearly_mm: inToMm(first(p, "yearlyrainin", "yrain_piezo")),
    rain_total_mm: inToMm(first(p, "totalrainin", "total_piezo")),
    rain_24h_mm: inToMm(num(p, "last24hrain_piezo")),
    rain_state: num(p, "srain_piezo"),
    lightning_count: num(p, "lightning_num"),
    lightning_distance_km: num(p, "lightning"),
    lightning_time: num(p, "lightning_time"),
    ws90_cap_volt: num(p, "ws90cap_volt"),
    ws90_batt_v: num(p, "wh90batt"),
    wh57_batt: num(p, "wh57batt"),
  };
}
