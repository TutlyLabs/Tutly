import { z } from "zod";

import type { RateLimitRule } from "@tutly/redis";
import { resolveClientIp } from "@tutly/auth/client-ip";
import { getRateLimiter } from "@tutly/redis";

import type { TRPCContext } from "../../trpc";
import { enqueueAndForget } from "../../jobs/enqueue";
import { sendEmail } from "../../jobs/send-email";
import { idempotentId } from "../idempotency";
import { RateLimitedError } from "../rate-limit";

const HOUR = 60 * 60;

export const contactInput = z.object({
  address: z.string().max(200),
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().max(200).pipe(z.email()),
  message: z.string().trim().min(10).max(2000),
});
type Message = z.infer<typeof contactInput>;

const FROM_ONE_ADDRESS: RateLimitRule = {
  name: "api:contact:address",
  limit: 10,
  windowSeconds: HOUR,
};
const TO_ONE_PERSON: RateLimitRule = {
  name: "api:contact:person",
  limit: 10,
  windowSeconds: 24 * HOUR,
};
/** So that a flood never holds up emails with a new password. */
const IN_ALL: RateLimitRule = {
  name: "api:contact:all",
  limit: 200,
  windowSeconds: HOUR,
};

async function enforceLimits(headers: Headers, personId: string) {
  const address = resolveClientIp(headers);
  const limits: [RateLimitRule, string | null][] = [
    [FROM_ONE_ADDRESS, address],
    [TO_ONE_PERSON, personId],
    [IN_ALL, "all"],
  ];
  // One after the other: who is stopped here does not use up the next one.
  for (const [rule, subject] of limits) {
    if (!subject) continue;
    const { retryAfterSeconds } = await getRateLimiter().consume(rule, subject);
    if (retryAfterSeconds > 0) throw new RateLimitedError(retryAfterSeconds);
  }
}

const escaped = (text: string) =>
  text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

const toHtml = (person: string, { name, email, message }: Message) => `
<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.5;color:#17181c;max-width:560px">
<p>Hello ${escaped(person)},</p>
<p><b>${escaped(name)}</b> (${escaped(email)}) wrote to you through your page on Tutly:</p>
<div style="margin:20px 0;padding:16px 20px;border-radius:12px;background:#f5f5f3;white-space:pre-wrap">${escaped(message)}</div>
<p>Reply to this email to answer. They then see your email address, before that they do not.</p>
<p style="color:#5f636b;font-size:14px">Tutly does not know who this is. Never send a password, a code or money. You can switch messages off on your profile, under "Edit".</p>
</div>`;

/** Passes a visitor's words on. Nothing of it is kept. */
export async function passOn(
  { headers }: Pick<TRPCContext, "headers">,
  person: { id: string; name: string; email: string },
  message: Message,
) {
  await enforceLimits(headers, person.id);
  await enqueueAndForget(
    sendEmail,
    {
      to: person.email,
      // Fixed words: a visitor must not write the subject of our emails.
      subject: "Someone wrote to you through your Tutly page",
      html: toHtml(person.name, message),
      replyTo: message.email,
    },
    {
      key: idempotentId(
        person.id,
        "profile:contact",
        `${message.email}:${message.message}`,
      ),
    },
  );
}
