import { setLocalDefaults } from "@hrms/shared";
import type { Env } from "./env";
import { buildApp } from "./app";
import { INTERNAL_HEADER } from "./lib/internal";
import { runScheduled } from "./services/jobs";
import { runHourly } from "./services/announcements";
import { runLearningReminders } from "./routes/learning";
import { purgeKioskPhotos } from "./routes/face-kiosk";

const app = buildApp();
const HOURLY = "0 * * * *";

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      // the internal-call header is only ever set inside the Worker; drop any from outside
      if (req.headers.has(INTERNAL_HEADER)) {
        const headers = new Headers(req.headers);
        headers.delete(INTERNAL_HEADER);
        req = new Request(req, { headers });
      }
      return app.fetch(req, env, ctx);
    }
    // Everything else is the single-page app (Workers static assets, SPA fallback).
    if (env.ASSETS) return env.ASSETS.fetch(req);
    return new Response("Not found", { status: 404 });
  },
  /** Cron Triggers: the daily jobs at 10:00 IST, and an hourly run for scheduled announcements. */
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    setLocalDefaults({ timeZone: env.DEFAULT_TIME_ZONE, currency: env.DEFAULT_CURRENCY });
    ctx.waitUntil(event.cron === HOURLY ? Promise.all([runHourly(env), runLearningReminders(env), purgeKioskPhotos(env)]) : runScheduled(env));
  },
} satisfies ExportedHandler<Env>;
