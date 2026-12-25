import { useRouter } from "next/navigation";

import { isCapacitorBuild } from "@/lib/native";
import { profileUrl } from "@/lib/profile-link";

/**
 * Where a profile opens. The phone app is built without the public pages and
 * shows a profile inside itself; it cannot open its own pages in a new tab.
 */
export const profilePath = (username: string) =>
  isCapacitorBuild
    ? `/profile/view?u=${encodeURIComponent(username)}`
    : `/u/${username}`;

export const profileTarget = isCapacitorBuild ? undefined : "_blank";

/** For places inside a card that is a link itself. */
export function useOpenProfile() {
  const router = useRouter();
  return (username: string) => {
    if (isCapacitorBuild) router.push(profilePath(username));
    else window.open(profilePath(username), "_blank");
  };
}

/** The address to share for the profile on screen. */
export const shownProfileUrl = () =>
  isCapacitorBuild
    ? profileUrl(new URLSearchParams(window.location.search).get("u") ?? "")
    : window.location.href;

/** The page of the phone app for a link of the website. */
export function pathInApp({ pathname, search, hash }: URL): string {
  const username = /^\/u\/([^/]+)\/?$/.exec(pathname)?.[1];
  return username
    ? profilePath(decodeURIComponent(username))
    : `${pathname}${search}${hash}`;
}
