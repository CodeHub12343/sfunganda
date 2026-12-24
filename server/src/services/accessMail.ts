import { log } from "@/util/log.js";
import { tick } from "@/worker/index.js";

// Sends the emails people are waiting for from the API itself, because the
// outbox worker is not deployed everywhere. Only these topics: anything older
// in the queue stays there until somebody decides to start the worker. Running
// both is safe, each email is claimed once.
export const ACCESS_TOPICS = ["mail.password_reset", "mail.password_changed", "mail.application_link"];
const MAX_PER_RUN = 50;

let running: Promise<void> | null = null;

export function deliverAccessMail(): Promise<void> {
  // A request that arrives during a run waits for a run of its own.
  const next = (running ?? Promise.resolve()).then(async () => {
    try {
      for (let i = 0; i < MAX_PER_RUN && (await tick(ACCESS_TOPICS)); i++);
    } catch (err) {
      log.error({ err: (err as Error).message }, "access_mail.failed");
    }
  });
  running = next;
  void next.then(() => {
    if (running === next) running = null;
  });
  return next;
}
