import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { loadConfig } from "./config.ts";
import { parseReport } from "./ecowitt.ts";
import { sendEvent } from "./tinybird.ts";

const BODY_LIMIT_BYTES = 64 * 1024;

const cfg = loadConfig();

function log(level: string, msg: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ ts: new Date().toISOString(), level, msg, ...extra }));
}

function constantTimeEquals(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function reply(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
  res.end(body);
}

async function readBody(req: IncomingMessage, limit: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new Error("request body too large");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "GET" && pathname === "/healthz") return reply(res, 200, "ok");
  if (pathname !== cfg.ingestPath) return reply(res, 404, "not found");
  if (req.method !== "POST") return reply(res, 405, "method not allowed");

  let body: string;
  try {
    body = await readBody(req, BODY_LIMIT_BYTES);
  } catch {
    return reply(res, 413, "payload too large");
  }

  const params = new URLSearchParams(body);
  if (!constantTimeEquals(params.get("PASSKEY") ?? "", cfg.passkey)) {
    log("warn", "rejected report: bad passkey");
    return reply(res, 403, "Forbidden");
  }

  const event = parseReport(body, new Date());

  try {
    await sendEvent(cfg.tinybird, event);
    log("info", "forwarded report", { timestamp: event.timestamp });
  } catch (err) {
    // Best effort: the station keeps no retry buffer and expects a prompt reply,
    // so a Tinybird outage must not wedge it. Log and still acknowledge; the next
    // report arrives on the station's normal interval.
    log("error", "tinybird forward failed", { timestamp: event.timestamp, error: String(err) });
  }

  // The station firmware treats only a plain "OK" body as success.
  reply(res, 200, "OK");
}

const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    log("error", "unhandled request error", { error: String(err) });
    if (!res.headersSent) reply(res, 500, "Internal error");
  });
});

server.listen(cfg.port, () => {
  log("info", "weather-radar listening", {
    port: cfg.port,
    path: cfg.ingestPath,
    datasource: cfg.tinybird.datasource,
  });
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    log("info", "shutting down", { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
