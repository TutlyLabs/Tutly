export interface SentEmail {
  to: string[];
  subject: string;
  body: string;
}

export const outbox: SentEmail[] = [];

export const EMAIL_API = "https://api.resend.com";

/** Stands in for the email provider. */
export async function acceptEmail(request: Request): Promise<Response> {
  const { to, subject, html } = (await request.json()) as {
    to: string[];
    subject: string;
    html: string;
  };
  outbox.push({ to, subject, body: html.replaceAll("&amp;", "&") });
  return Response.json({ id: `email-${outbox.length}` });
}
