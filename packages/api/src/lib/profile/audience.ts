import type { ProfileAudience } from "@tutly/db/browser";
import { moduleEnabled } from "@tutly/auth/modules";

/** Parts of a page the owner can hide. The header always shows. */
export const PROFILE_SECTIONS = [
  "college",
  "projects",
  "skills",
  "certificates",
  "activity",
  "links",
  "about",
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/** Staff are the student's own mentor and the staff of the college. */
export type Viewer = "SELF" | "STAFF" | "COLLEGE" | "ANYONE";
export type Audience = "ONLY_ME" | ProfileAudience;

/** Hidden from other students while the birth date says under 18. */
const ADULTS_ONLY: readonly ProfileSection[] = ["activity", "links"];

export interface Visibility {
  isProfilePublic: boolean;
  /** Its college, which can keep every profile inside. */
  organization: { modules: unknown } | null;
  profile: {
    audience: ProfileAudience;
    hiddenSections: string[];
    dateOfBirth: Date | null;
  } | null;
}

export function isUnder18(dateOfBirth: Date | null, now: Date): boolean {
  if (!dateOfBirth) return false;
  const birthday = new Date(dateOfBirth);
  birthday.setUTCFullYear(birthday.getUTCFullYear() + 18);
  return birthday > now;
}

/**
 * Who can open the page. An unknown age counts as under 18: "ANYONE" is only
 * ever stored after the owner confirmed being an adult.
 */
export function audienceOf(
  { isProfilePublic, profile, organization }: Visibility,
  now: Date,
): Audience {
  if (!isProfilePublic) return "ONLY_ME";
  if (profile?.audience !== "ANYONE") return "COLLEGE";
  if (!moduleEnabled(organization, "public_profiles")) return "COLLEGE";
  return isUnder18(profile.dateOfBirth, now) ? "COLLEGE" : "ANYONE";
}

/** What an open page shows, whoever may open it. */
export function shownSections(
  { profile }: Visibility,
  now: Date,
): ReadonlySet<ProfileSection> {
  const hidden: string[] = [...(profile?.hiddenSections ?? [])];
  if (isUnder18(profile?.dateOfBirth ?? null, now)) hidden.push(...ADULTS_ONLY);
  return new Set(PROFILE_SECTIONS.filter((name) => !hidden.includes(name)));
}

/** `null` when the viewer may not know that the page exists. */
export function visibleSections(
  viewer: Viewer,
  person: Visibility,
  now: Date,
): ReadonlySet<ProfileSection> | null {
  if (viewer === "SELF" || viewer === "STAFF") return new Set(PROFILE_SECTIONS);

  const audience = audienceOf(person, now);
  if (audience === "ONLY_ME") return null;
  if (viewer === "ANYONE" && audience !== "ANYONE") return null;
  return shownSections(person, now);
}
