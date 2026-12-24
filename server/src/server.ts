import { env } from "@/config/env.js";
import { connectDB, disconnectDB } from "@/config/db.js";
import { log } from "@/util/log.js";
import { buildApp } from "./app.js";
import { deliverAccessMail } from "./services/accessMail.js";
import { purgeVerifications } from "./services/verifications.js";

async function main(): Promise<void> {
  await connectDB();
  const app = buildApp();
  const server = app.listen(env.PORT, () => {
    log.info({ port: env.PORT }, "api.listening");
  });
  // Node closes idle connections after 5 seconds, which cut off the website
  // while it was reusing one. Stay open longer than the proxies in front do.
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;

  // Runs here and not in the outbox worker, which is not deployed everywhere:
  // deleting identity photos on time must not depend on an optional process.
  const purge = () =>
    purgeVerifications()
      .then((n) => n > 0 && log.info({ purged: n }, "verification.purge"))
      .catch((err: Error) => log.error({ err: err.message }, "verification.purge_failed"));
  void purge();
  setInterval(purge, 60 * 60 * 1000).unref();

  // Retries password and application links that could not be sent at once.
  setInterval(() => void deliverAccessMail(), 30 * 1000).unref();

  const stop = async (signal: string) => {
    log.info({ signal }, "api.shutting_down");
    server.close(async (err) => {
      if (err) {
        log.error({ err: err.message }, "api.close_failed");
        process.exit(1);
      }
      await disconnectDB();
      process.exit(0);
    });
    // Hard limit so we never hang forever on shutdown.
    setTimeout(() => {
      log.error("api.force_exit");
      process.exit(1);
    }, 15_000).unref();
  };

  process.on("SIGINT", () => void stop("SIGINT"));
  process.on("SIGTERM", () => void stop("SIGTERM"));
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("api.startup_failed:", err);
  process.exit(1);
});
