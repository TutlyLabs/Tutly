const SYSTEMS: [RegExp, string][] = [
  [/iphone|ipod/i, "iPhone"],
  [/ipad/i, "iPad"],
  [/android(?!.*mobile)/i, "Android tablet"],
  [/android/i, "Android phone"],
  [/windows/i, "Windows"],
  [/cros/i, "Chromebook"],
  [/mac os|macintosh/i, "Mac"],
  [/linux/i, "Linux"],
];

/** In this order: most browsers also carry the names of others. */
const BROWSERS: [RegExp, string][] = [
  [/; wv\)|tutly/i, "Tutly app"],
  [/edg(e|a|ios)?\//i, "Edge"],
  [/opr\/|opera/i, "Opera"],
  [/samsungbrowser/i, "Samsung Internet"],
  [/firefox|fxios/i, "Firefox"],
  [/chrome|crios/i, "Chrome"],
  [/safari/i, "Safari"],
];

const nameIn = (names: [RegExp, string][], userAgent: string) =>
  names.find(([pattern]) => pattern.test(userAgent))?.[1];

/** "Android phone, Chrome", as far as the device says what it is. */
export function describeDevice(userAgent: string | null | undefined) {
  const system = nameIn(SYSTEMS, userAgent ?? "");
  const browser = nameIn(BROWSERS, userAgent ?? "");
  return {
    name: [system, browser].filter(Boolean).join(", ") || "Another device",
    isHandheld: /iPhone|iPad|Android/.test(system ?? ""),
  };
}
