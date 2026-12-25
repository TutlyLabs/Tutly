import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

interface OutgoingEmail {
  to: string | string[];
  subject: string;
  react?: ReactNode;
  html?: string;
  text?: string;
}

export interface SentEmail {
  to: string[];
  subject: string;
  body: string;
}

export const outbox: SentEmail[] = [];

export class Resend {
  emails = {
    send: (email: OutgoingEmail) => {
      const body = email.react
        ? renderToStaticMarkup(email.react)
        : (email.html ?? email.text ?? "");
      outbox.push({
        to: [email.to].flat(),
        subject: email.subject,
        body: body.replaceAll("&amp;", "&"),
      });
      return Promise.resolve({
        data: { id: `email-${outbox.length}` },
        error: null,
      });
    },
  };
}
