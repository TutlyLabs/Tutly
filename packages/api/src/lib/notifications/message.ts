const SEPARATOR = ": ";

/** The app shows one line; a phone shows a title and a text below it. */
export const toMessage = (title: string, body: string) =>
  `${title}${SEPARATOR}${body}`;

export function splitMessage(message: string): { title: string; body: string } {
  const at = message.indexOf(SEPARATOR);
  return at < 0
    ? { title: "Tutly", body: message }
    : {
        title: message.slice(0, at),
        body: message.slice(at + SEPARATOR.length),
      };
}
