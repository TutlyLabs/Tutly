export interface SentEmail {
  to: string[];
  subject: string;
  body: string;
  replyTo?: string;
}

export const outbox: SentEmail[] = [];

export const EMAIL_API = "https://api.resend.com";

/** Stands in for the email provider. */
export async function acceptEmail(request: Request): Promise<Response> {
  const { to, subject, html, reply_to } = (await request.json()) as {
    to: string[];
    subject: string;
    html: string;
    reply_to?: string;
  };
  outbox.push({
    to,
    subject,
    body: html.replaceAll("&amp;", "&"),
    ...(reply_to && { replyTo: reply_to }),
  });
  return Response.json({ id: `email-${outbox.length}` });
}
