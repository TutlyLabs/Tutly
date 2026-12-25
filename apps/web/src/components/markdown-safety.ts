const ALLOWED_TAGS = new Set(
  `a abbr b blockquote br caption code col colgroup dd del details div dl dt em
  figcaption figure h1 h2 h3 h4 h5 h6 hr i img input ins kbd li mark ol p path
  picture pre q s samp section small source span strong sub summary sup svg
  table tbody td tfoot th thead tr u ul var video`.split(/\s+/),
);

export function isAllowedMarkdownElement(element: { tagName: string }) {
  return ALLOWED_TAGS.has(element.tagName);
}

const SAFE_PROTOCOL = /^(?:https?|mailto|tel):|^data:image\/(?!svg)/i;

/** Keeps relative links and safe protocols; anything else becomes empty. */
export function safeMarkdownUrl(url: string) {
  const trimmed = url.trim();
  const hasProtocol = /^[^/?#]*:/.test(trimmed);
  return !hasProtocol || SAFE_PROTOCOL.test(trimmed) ? trimmed : "";
}
