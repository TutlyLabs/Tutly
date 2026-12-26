import { Bell, LockKeyhole, UserRound } from "lucide-react";

import type { NavGroup, NavLink } from "./navigation";

/** Open from the account menu and the bell. */
const ACCOUNT: NavLink[] = [
  { title: "Notifications", url: "/notifications", icon: Bell },
  { title: "Edit profile", url: "/profile", icon: UserRound },
  { title: "Password", url: "/change-password", icon: LockKeyhole },
];

/** What else people call a page. */
const WORDS: Partial<Record<string, string>> = {
  "/dashboard": "dashboard start overview",
  "/schedule": "calendar timetable holidays",
  "/courses": "classes subjects lessons",
  "/assignments": "homework tasks work marks",
  "/exercises": "practice coding problems programs sql",
  "/playgrounds": "code editor practice",
  "/leaderboard": "ranking points league",
  "/coding-platforms/leaderboard": "leetcode codechef codeforces hackerrank",
  "/community": "chat messages questions doubts",
  "/bookmarks": "saved",
  "/drive": "files storage uploads",
  "/tutor/assignments/submissions": "evaluation marking review hand-ins",
  "/tutor/attendance": "present absent zoom",
  "/tutor/report": "statistics glimpse download students",
  "/tutor/leaderboard": "ranking points league",
  "/tutor/manage-users": "students mentors users enrol",
  "/tutor/video-runs": "video runs uploads",
  "/tutor/api-keys": "tokens integrations",
  "/notifications": "bell alerts settings",
  "/profile": "account settings photo portfolio",
  "/change-password": "security sign in",
};

const startsWith = (words: string, asked: readonly string[]) =>
  asked.every((part) =>
    words.split(/[\s-]+/).some((word) => word.startsWith(part)),
  );

/**
 * Every page of the menu, or those with these beginnings of words. A page that
 * is called so comes before one that people only know under this name.
 */
export function findPages(groups: readonly NavGroup[], typed = ""): NavLink[] {
  const asked = typed.toLowerCase().split(/\s+/).filter(Boolean);
  const pages = [...groups.flatMap(({ links }) => links), ...ACCOUNT].filter(
    ({ phoneOnly }) => !phoneOnly,
  );
  const isCalled = ({ title }: NavLink) =>
    startsWith(title.toLowerCase(), asked);
  const isKnownAs = (page: NavLink) =>
    startsWith(`${page.title} ${WORDS[page.url] ?? ""}`.toLowerCase(), asked);
  return [
    ...pages.filter(isCalled),
    ...pages.filter((page) => !isCalled(page) && isKnownAs(page)),
  ];
}
