export const TRACKERS = "/trackers";
export const NEW_TRACKER = "/trackers/new";
export const trackerHref = (id: string) =>
  `/trackers/detail?id=${encodeURIComponent(id)}`;
export const editTrackerHref = (id: string) =>
  `/trackers/new?id=${encodeURIComponent(id)}`;
/** Everybody who has it can open it. */
export const sharedPath = (key: string) => `/t/${key}`;
/** The same list inside the app. */
export const sharedHref = (key: string) =>
  `/trackers/shared?key=${encodeURIComponent(key)}`;
export const FOCUS = "/focus";
export const YOUR_WEEK = "/your-week";
