import express, { Router } from "express";
import { log } from "@/util/log.js";
import { parseWebhookEvent, verifyWebhookSignature } from "@/integrations/persona.js";
import { applyVerificationResult } from "@/services/applications.js";

const router = Router();

// Persona posts inquiry lifecycle events here. The signature is checked
// against the raw bytes before the payload is parsed or trusted for anything,
// and the handler is idempotent so Persona's retries are safe.
router.post(
  "/persona",
  express.raw({ type: "application/json", limit: "256kb" }),
  async (req, res, next) => {
    try {
      const raw = (req.body as Buffer).toString("utf-8");
      if (!verifyWebhookSignature(raw, req.header("persona-signature"))) {
        res.status(401).json({ error: { code: "unauthorized", message: "bad signature" } });
        return;
      }

      let payload: unknown;
      try {
        payload = JSON.parse(raw);
      } catch {
        res.status(400).json({ error: { code: "bad_request", message: "bad json" } });
        return;
      }

      const parsedEvent = parseWebhookEvent(payload);
      if (!parsedEvent) {
        // A lifecycle event we do not act on. Acknowledge so Persona stops
        // retrying rather than leaving it queued forever.
        res.status(200).json({ data: { outcome: "ignored" } });
        return;
      }

      const result = await applyVerificationResult({
        inquiry_id: parsedEvent.inquiry_id,
        result: parsedEvent.result,
        provider_status: parsedEvent.status,
        provider_reason: parsedEvent.reason,
        event_at: parsedEvent.event_at,
      });

      log.info(
        { inquiry_id: parsedEvent.inquiry_id, result: parsedEvent.result, applied: result.applied },
        "persona.webhook.ingest"
      );
      res.status(200).json({ data: { outcome: result.applied ? "applied" : "skipped" } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
