export const ROOMS = "/rooms";
export const roomHref = (id: string) =>
  `/rooms/room?id=${encodeURIComponent(id)}`;
/** What is sent to a friend. */
export const roomPath = (key: string) => `/r/${key}`;
/** The same invitation inside the app. */
export const roomInviteHref = (key: string) =>
  `/rooms/shared?key=${encodeURIComponent(key)}`;
