import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BookOpen,
  Braces,
  Bookmark,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  CodeXml,
  Download,
  Film,
  Globe,
  HardDrive,
  House,
  KeyRound,
  ListChecks,
  MessagesSquare,
  NotebookPen,
  Plug,
  Sparkles,
  SquareTerminal,
  Trophy,
  UsersRound,
} from "lucide-react";

import type { Role } from "@tutly/db/browser";

import type {
  PermissionCheck,
  PermissionContext,
} from "@/lib/permissions/core";
import { can } from "@/lib/permissions/core";

export interface NavLink {
  title: string;
  url: string;
  icon: LucideIcon;
  /** Only useful inside the phone app. */
  phoneOnly?: boolean;
}

export interface NavGroup {
  id: string;
  /** The first group has no heading. */
  title?: string;
  links: NavLink[];
  /** Starts folded until the person opens it or visits a page inside. */
  folded?: boolean;
}

interface GatedLink extends NavLink {
  permission: PermissionCheck;
}

interface GatedGroup extends Omit<NavGroup, "links"> {
  links: GatedLink[];
}

/*
 * Role grants are strict supersets, so a learner-only link cannot be expressed
 * as a grant only learners hold. `submission:list` is the lowest staff grant.
 */
const STAFF: PermissionCheck["none"] = [{ submission: ["list"] }];

const link = (
  title: string,
  url: string,
  icon: LucideIcon,
  permission: PermissionCheck,
): GatedLink => ({ title, url, icon, permission });

const HOME = link("Home", "/dashboard", House, {
  all: [{ dashboard: ["read"] }],
});
const SCHEDULE = link("Schedule", "/schedule", CalendarDays, {
  all: [{ schedule: ["list"] }],
});
const COURSES = link("Courses", "/courses", BookOpen, {
  all: [{ course: ["list"] }],
});
const PLAYGROUNDS = link("Playgrounds", "/playgrounds", CodeXml, {
  all: [{ sandbox: ["read"] }],
});
const COMMUNITY = link("Community", "/community", MessagesSquare, {
  all: [{ chat: ["list"] }],
});
const NOTES = link("Notes", "/notes", NotebookPen, {
  all: [{ note: ["list"] }],
});
const BOOKMARKS = link("Bookmarks", "/bookmarks", Bookmark, {
  all: [{ bookmark: ["list"] }],
});
const DRIVE = link("Drive", "/drive", HardDrive, { all: [{ file: ["list"] }] });
const DOWNLOADS: GatedLink = {
  ...link("Downloads", "/downloads", Download, { all: [{ file: ["list"] }] }),
  phoneOnly: true,
};

const CODING_PROFILES = link(
  "Coding profiles",
  "/coding-platforms/leaderboard",
  SquareTerminal,
  { all: [{ codingProfile: ["list"] }], none: STAFF },
);
/** Students see it once a teacher has put an exercise there. */
const EXERCISES = link("Exercises", "/exercises", Braces, {
  all: [{ course: ["list"] }],
});
/** Only for students who learn to code. The pages stay open for everybody. */
const ABOUT_CODE: GatedLink[] = [PLAYGROUNDS, CODING_PROFILES];

const LEARNER_NAV: GatedGroup[] = [
  {
    id: "main",
    links: [
      HOME,
      SCHEDULE,
      COURSES,
      link("Assignments", "/assignments", ClipboardList, {
        all: [{ assignment: ["list"] }],
        none: STAFF,
      }),
    ],
  },
  {
    id: "practice",
    title: "Practice",
    links: [
      EXERCISES,
      PLAYGROUNDS,
      link("Leaderboard", "/leaderboard", Trophy, {
        all: [{ leaderboard: ["read"] }],
        none: STAFF,
      }),
      CODING_PROFILES,
    ],
  },
  {
    id: "together",
    title: "Together",
    links: [COMMUNITY, NOTES, BOOKMARKS, DRIVE, DOWNLOADS],
  },
];

const STAFF_NAV: GatedGroup[] = [
  {
    id: "main",
    links: [
      HOME,
      SCHEDULE,
      COURSES,
      link("Assignments", "/tutor/assignments", ClipboardList, {
        all: [{ assignment: ["evaluate"] }],
      }),
    ],
  },
  {
    id: "teaching",
    title: "Teaching",
    links: [
      link("Submissions", "/tutor/assignments/submissions", ListChecks, {
        all: [{ submission: ["list"] }],
      }),
      EXERCISES,
      link("Attendance", "/tutor/attendance", CalendarCheck, {
        all: [{ attendance: ["list"] }],
      }),
      link("Reports", "/tutor/report", ChartColumn, {
        all: [{ report: ["read"] }],
      }),
      link("Leaderboard", "/tutor/leaderboard", Trophy, {
        all: [{ leaderboard: ["read"] }, { submission: ["list"] }],
      }),
    ],
  },
  {
    id: "together",
    title: "Together",
    links: [COMMUNITY, NOTES, DRIVE, DOWNLOADS],
  },
  {
    id: "people",
    title: "People",
    folded: true,
    links: [
      link("Users", "/tutor/manage-users", UsersRound, {
        all: [{ user: ["list"] }],
      }),
      link("Activity", "/tutor/activity", Activity, {
        all: [{ user: ["list"] }],
      }),
    ],
  },
  {
    // What most staff open rarely or never.
    id: "other",
    title: "Other",
    folded: true,
    links: [
      BOOKMARKS,
      PLAYGROUNDS,
      // Mentors can list videos, but this page exists to re-render them.
      link("Uploaded videos", "/tutor/video-runs", Film, {
        all: [{ video: ["retry"] }],
      }),
    ],
  },
];

/** Stands in the menu of the account. */
const ACCOUNT_LINKS: GatedLink[] = [
  link("API keys", "/tutor/api-keys", KeyRound, {
    all: [{ apiKey: ["list"] }],
  }),
];

const CONSOLE_NAV: GatedGroup[] = [
  {
    id: "console",
    links: [
      link("Home", "/super-admin", House, {
        all: [{ organization: ["list"] }],
      }),
      link("Colleges", "/super-admin/organizations", Building2, {
        all: [{ organization: ["list"] }],
      }),
      link("Users", "/super-admin/users", UsersRound, {
        all: [{ user: ["list"] }],
      }),
      link("Domains", "/super-admin/domains", Globe, {
        all: [{ domain: ["list"] }],
      }),
    ],
  },
];

const IS_CONSOLE: PermissionCheck = { all: [{ organization: ["list"] }] };
const IS_STAFF: PermissionCheck = { all: [{ submission: ["list"] }] };

export interface NavFlags {
  integrations?: boolean;
  assistant?: boolean;
  /** Off while a student has nothing planned. The page itself stays open. */
  schedule?: boolean;
  /** Off for a student who has nothing to do with code. */
  code?: boolean;
  /** Off for a student while there is nothing to practise. */
  exercises?: boolean;
  /** Weekly leagues are on in a course of this person. */
  league?: boolean;
}

const RANKINGS = new Set(["/leaderboard", "/tutor/leaderboard"]);

const contextOf = (role: Role): PermissionContext => ({
  role,
  isAdmin: false,
  adminForCourseIds: [],
});

export function getAccountLinks(role: Role): NavLink[] {
  const ctx = contextOf(role);
  // The console has no pages of a college.
  if (can(ctx, IS_CONSOLE)) return [];
  return ACCOUNT_LINKS.filter((link) => can(ctx, link.permission)).map(
    ({ permission: _permission, ...link }) => link,
  );
}

export function getNavigation(role: Role, flags: NavFlags = {}): NavGroup[] {
  const ctx = contextOf(role);
  const source = can(ctx, IS_CONSOLE)
    ? CONSOLE_NAV
    : can(ctx, IS_STAFF)
      ? STAFF_NAV
      : LEARNER_NAV;

  const groups: NavGroup[] = source.map(({ links, ...group }) => ({
    ...group,
    links: links
      .filter((link) => can(ctx, link.permission))
      .filter((link) => link !== SCHEDULE || (flags.schedule ?? true))
      .filter((link) => link !== EXERCISES || flags.exercises)
      .filter((link) => !ABOUT_CODE.includes(link) || (flags.code ?? true))
      .map(({ permission: _permission, ...link }) =>
        flags.league && RANKINGS.has(link.url)
          ? { ...link, title: "League" }
          : link,
      ),
  }));

  const extras: NavLink[] = [
    ...(flags.assistant
      ? [{ title: "Assistant", url: "/ai", icon: Sparkles }]
      : []),
    ...(flags.integrations
      ? [{ title: "Integrations", url: "/integrations", icon: Plug }]
      : []),
  ];
  if (extras.length > 0) {
    groups.push({ id: "tools", title: "Tools", links: extras });
  }

  return groups.filter((group) => group.links.length > 0);
}

const TAB_URLS = {
  learner: ["/dashboard", "/courses", "/assignments", "/leaderboard"],
  staff: [
    "/dashboard",
    "/courses",
    "/tutor/assignments/submissions",
    "/tutor/attendance",
  ],
};

/** The destinations next to "More" at the bottom of a phone. */
export function getTabs(groups: NavGroup[]): NavLink[] {
  const links = groups.flatMap((group) => group.links);
  const staff = links.some((item) => item.url.startsWith("/tutor"));
  const picked = TAB_URLS[staff ? "staff" : "learner"].flatMap(
    (url) => links.find((item) => item.url === url) ?? [],
  );
  return picked.length > 0 ? picked : links.slice(0, 4);
}

/** Work with pages of its own, reached from the list of all work. */
const WORK = /^\/(?:assignments|tests|exercises|tutor\/tests)(?:\/|$)/;

/** The most specific link wins, so a child page never lights up its parent. */
export function activeLink(
  groups: NavGroup[],
  pathname: string,
): NavLink | undefined {
  const links = groups.flatMap((group) => group.links);
  const [closest] = links
    .filter(({ url }) => pathname === url || pathname.startsWith(`${url}/`))
    .sort((a, b) => b.url.length - a.url.length);
  // Staff open work at the same address as students.
  return closest || !WORK.test(pathname)
    ? closest
    : links.find(({ url }) => url.endsWith("/assignments"));
}

const OUTSIDE_THE_MENU: Record<string, string> = {
  "/change-password": "Password",
  "/coding-platforms": "Coding profiles",
  "/vscode": "Editor",
};

/** What the top bar says, and where its back arrow goes. */
export function pageTitle(
  groups: NavGroup[],
  pathname: string,
): { title: string; back?: string } {
  const active = activeLink(groups, pathname);
  if (active) {
    return pathname === active.url
      ? { title: active.title }
      : { title: active.title, back: active.url };
  }
  const [first = ""] = pathname.split("/").filter(Boolean);
  const words = first.replace(/-/g, " ");
  return {
    title:
      OUTSIDE_THE_MENU[`/${first}`] ??
      words.charAt(0).toUpperCase() + words.slice(1),
  };
}
