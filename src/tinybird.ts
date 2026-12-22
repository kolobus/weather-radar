// Append one event to a Tinybird datasource through the Events API:
//   POST {host}/v0/events?name={datasource}
// with a newline-delimited JSON body. One report maps to one line here.

import type { TinybirdConfig } from "./config.ts";
import type { WeatherEvent } from "./ecowitt.ts";

export async function sendEvent(cfg: TinybirdConfig, event: WeatherEvent): Promise<void> {
  const url = `${cfg.host}/v0/events?name=${encodeURIComponent(cfg.datasource)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${cfg.token}`,
      "content-type": "application/x-ndjson",
    },
    body: `${JSON.stringify(event)}\n`,
    signal: AbortSignal.timeout(cfg.timeoutMs),
  });

  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`tinybird responded ${res.status}: ${detail}`);
  }
}
