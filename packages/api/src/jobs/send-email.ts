import { z } from "zod";

import { createOutboundFetch } from "../lib/outbound";
import { defineJob, PermanentJobError } from "./define";

const SENDER = "Tutly <no-reply@otp.tutly.in>";

const fetch = createOutboundFetch({ service: "Email", timeoutMs: 10_000 });

export const sendEmail = defineJob({
  name: "email.send",
  lane: "email",
  sensitive: true,
  input: z.object({
    to: z.string(),
    subject: z.string(),
    html: z.string(),
    replyTo: z.string().optional(),
  }),

  async run({ to, subject, html, replyTo }, { jobId }) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new PermanentJobError("RESEND_API_KEY is not set");

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        // The provider sends one email per key, so a retry cannot send two.
        "Idempotency-Key": jobId,
      },
      body: JSON.stringify({
        from: SENDER,
        to: [to],
        subject,
        html,
        reply_to: replyTo,
      }),
    });
    if (response.ok) return;

    const reason = `email provider answered with status ${response.status}`;
    const mayWorkLater =
      response.status >= 500 ||
      response.status === 429 ||
      response.status === 409;
    throw mayWorkLater ? new Error(reason) : new PermanentJobError(reason);
  },
});
