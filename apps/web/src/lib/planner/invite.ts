import { sharedCourseHref } from "@/lib/own-course/hrefs";
import { roomInviteHref } from "@/lib/rooms/hrefs";

import { sharedHref } from "./hrefs";

const KEY = "tutly:invite";
const VALID_MS = 24 * 60 * 60_000;
const HREFS = {
  tracker: sharedHref,
  course: sharedCourseHref,
  room: roomInviteHref,
};

type Thing = keyof typeof HREFS;
interface Invite {
  thing: Thing;
  key: string;
}

/** What somebody wanted before signing in. The home opens it once. */
export function keepInvite(invite: Invite) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...invite, at: Date.now() }));
  } catch {
    // The link can be opened again after signing in.
  }
}

/** Where it is inside the app. */
export function takeInvite(): string | null {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return null;
    localStorage.removeItem(KEY);
    const { thing, key, at } = JSON.parse(text) as Partial<
      Invite & { at: number }
    >;
    const isValid = typeof at === "number" && Date.now() - at < VALID_MS;
    if (!isValid || typeof key !== "string" || !thing) return null;
    return Object.hasOwn(HREFS, thing) ? HREFS[thing](key) : null;
  } catch {
    return null;
  }
}
