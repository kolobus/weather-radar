# weather-radar

A small HTTP service that accepts weather reports from an Ecowitt-protocol
station and forwards each one to [Tinybird](https://www.tinybird.co) as an event.

It speaks the Ecowitt "customized server" upload protocol, so a station (or a
second upload target on one) can post to it unchanged. Imperial readings are
converted to metric and written as a typed, metric-only JSON event. The service
keeps no state and stores nothing locally.

## How it works

1. The station POSTs `application/x-www-form-urlencoded` with a `PASSKEY` field
   and imperial sensor values.
2. The service checks `PASSKEY` (constant-time) against `WEATHER_PASSKEY`.
3. It parses the report, converts to metric, and appends one event to Tinybird
   via the Events API.
4. It replies with a plain `OK`, which the station firmware treats as success.

Forwarding is best effort: the station keeps no retry buffer and expects a
prompt reply, so if Tinybird is briefly unavailable the failure is logged and
the report is still acknowledged. The next report arrives on the station's
normal interval.

`GET /healthz` returns `ok` for container health checks.

## Configuration

All configuration is read from the environment at startup; there are no secrets
or identities baked into the image. Required variables are validated on boot and
the process exits with a clear message if one is missing.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `WEATHER_PASSKEY` | yes | — | Expected `PASSKEY` from the station; others get 403 |
| `TINYBIRD_TOKEN` | yes | — | Token allowed to append to the datasource |
| `PORT` | no | `8080` | Listen port |
| `INGEST_PATH` | no | `/api/weather/report` | Path the station posts to |
| `TINYBIRD_HOST` | no | `https://api.tinybird.co` | Tinybird API host for your region |
| `TINYBIRD_DATASOURCE` | no | `weather_radar` | Datasource events are appended to |
| `TINYBIRD_TIMEOUT_MS` | no | `10000` | Per-report timeout talking to Tinybird |

Copy `.env.example` to `.env` and fill in the two required values.

## Tinybird setup (free tier)

1. Create a workspace and note its **API host** (shown in the UI; set
   `TINYBIRD_HOST` to it).
2. Create a **token** with append rights to the datasource and put it in
   `TINYBIRD_TOKEN`.
3. Create the datasource. Either push the schema in
   [`tinybird/weather_radar.datasource`](tinybird/weather_radar.datasource) with
   `tb push`, or just start the service — the first event creates it by
   inference. The provided schema is recommended so column types are explicit.

## Run

With Docker:

```sh
docker build -t weather-radar .
docker run --rm -p 8080:8080 --env-file .env weather-radar
```

With Docker Compose:

```sh
docker compose up --build
```

Locally (Node 24+ runs the TypeScript sources directly):

```sh
npm install
npm run dev     # node --watch src/index.ts, no build step
```

Or build and run the compiled output:

```sh
npm run build
npm start
```

## Point the station at it

On the station's **Customized** weather-upload screen set:

- Protocol: **Ecowitt**
- Server / IP: the host running this service
- Path: the value of `INGEST_PATH` (default `/api/weather/report`)
- Port: the value of `PORT` (default `8080`)

Expose it over the public internet behind TLS (a reverse proxy such as Caddy,
nginx, or a tunnel). The `PASSKEY` check is the only authentication, so TLS is
how you keep the passkey off the wire.

## Event shape

Each report becomes one JSON event. Values are metric; absent sensors are
`null`. See [`src/ecowitt.ts`](src/ecowitt.ts) for the full mapping.

```json
{
  "timestamp": "2026-12-22T10:00:00.000Z",
  "received_at": "2026-12-22T10:00:01.234Z",
  "temp_c": 14.3,
  "humidity": 72,
  "wind_speed_ms": 3.1,
  "wind_gust_ms": 5.4,
  "baro_rel_mmhg": 765.2,
  "solar_radiation": 331.6,
  "uv_index": 2,
  "rain_rate_mm": 0,
  "lightning_count": 0,
  "wh57_batt": 3
}
```

## Quick test

```sh
curl -s -X POST "http://localhost:8080/api/weather/report" \
  --data-urlencode "PASSKEY=$WEATHER_PASSKEY" \
  --data-urlencode "tempf=57.7" \
  --data-urlencode "humidity=72" \
  --data-urlencode "windspeedmph=6.9" \
  --data-urlencode "solarradiation=331.6" \
  --data-urlencode "dateutc=2026-12-22 10:00:00"
# -> OK   (and one event lands in Tinybird)
```

## License

No license is included. Add one before publishing if you intend others to reuse
the code.
