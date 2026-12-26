/** Submitted pages run in their own origin, away from the app's session. */
export const STATIC_PREVIEW_SANDBOX =
  "allow-scripts allow-forms allow-modals allow-popups";

const STANDINS = `<script src="/preview/standins.js"></script>`;

/** A separate origin has no storage or cookies, so pages get stand-ins first. */
export function withStandins(html: string) {
  const head = /<head\b[^>]*>/i;
  if (head.test(html)) {
    return html.replace(head, (tag) => `${tag}${STANDINS}`);
  }
  return html.replace(
    /^\s*(?:<!doctype[^>]*>)?/i,
    (doctype) => `${doctype}${STANDINS}`,
  );
}
