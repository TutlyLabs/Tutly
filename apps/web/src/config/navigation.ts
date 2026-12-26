import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Bookmark,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  CodeXml,
  Download,
  Film,
  Folder,
  Globe,
  House,
  KeyRound,
  ListChecks,
  MessagesSquare,
  NotebookPen,
  Plug,
  Sparkles,
  SquareTerminal,
  Target,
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
// "Drive" beside a recording means the one of Google.
const FILES = link("Files", "/drive", Folder, { all: [{ file: ["list"] }] });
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
/** Only for students who learn to code. The pages stay open for everybody. */
const ABOUT_CODE: GatedLink[] = [PLAYGROUNDS, CODING_PROFILES];

const ASSIGNMENTS = link("Assignments", "/assignments", ClipboardList, {
  all: [{ assignment: ["list"] }],
  none: STAFF,
});
const TRACKERS = link("Trackers", "/trackers", Target, {
  all: [{ dashboard: ["read"] }],
  none: STAFF,
});

const LEARNER_NAV: GatedGroup[] = [
  {
    id: "main",
    links: [HOME, SCHEDULE, COURSES, ASSIGNMENTS],
  },
  {
    id: "practice",
    title: "Practice",
    links: [
      PLAYGROUNDS,
      link("League", "/leaderboard", Trophy, {
        all: [{ leaderboard: ["read"] }],
        none: STAFF,
      }),
      TRACKERS,
      CODING_PROFILES,
    ],
  },
  {
    id: "together",
    title: "Together",
    links: [COMMUNITY, NOTES, BOOKMARKS, FILES, DOWNLOADS],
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
      link("Attendance", "/tutor/attendance", CalendarCheck, {
        all: [{ attendance: ["list"] }],
      }),
      link("Reports", "/tutor/report", ChartColumn, {
        all: [{ report: ["read"] }],
      }),
      link("League", "/tutor/leaderboard", Trophy, {
        all: [{ leaderboard: ["read"] }, { submission: ["list"] }],
      }),
    ],
  },
  {
    id: "together",
    title: "Together",
    links: [COMMUNITY, NOTES, FILES, DOWNLOADS],
  },
  {
    id: "people",
    title: "People",
    folded: true,
    links: [
      link("Everybody", "/tutor/manage-users", UsersRound, {
        all: [{ user: ["create"] }],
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
  /** Off for a student without any course. */
  course?: boolean;
  /** On for a student who is signed in themselves: a plan is private. */
  plan?: boolean;
  /** On in a course of this person. Nothing else ranks people. */
  league?: boolean;
}

const LEAGUE = new Set(["/leaderboard", "/tutor/leaderboard"]);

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
      .filter((link) => link !== ASSIGNMENTS || (flags.course ?? true))
      .filter((link) => link !== TRACKERS || (flags.plan ?? false))
      .filter((link) => !ABOUT_CODE.includes(link) || (flags.code ?? true))
      .filter((link) => !LEAGUE.has(link.url) || flags.league)
      .map(({ permission: _permission, ...link }) => link),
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

const TABS = 4;
/** The first ones that are in the menu. */
const TAB_URLS = {
  learner: [
    "/dashboard",
    "/courses",
    "/assignments",
    "/trackers",
    "/leaderboard",
    "/community",
  ],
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
  return (picked.length > 0 ? picked : links).slice(0, TABS);
}

const OPENED_FROM: Record<string, string> = {
  "/assignments/": "/tutor/assignments",
  "/focus": "/dashboard",
  "/your-week": "/dashboard",
};

/** The most specific link wins, so a child page never lights up its parent. */
export function activeLink(
  groups: NavGroup[],
  pathname: string,
): NavLink | undefined {
  const links = groups.flatMap((group) => group.links);
  const [closest] = links
    .filter(({ url }) => pathname === url || pathname.startsWith(`${url}/`))
    .sort((a, b) => b.url.length - a.url.length);
  if (closest) return closest;
  // Pages that open from another one, or at the address of the students.
  const home = Object.keys(OPENED_FROM).find((page) =>
    pathname.startsWith(page),
  );
  return links.find(({ url }) => home && url === OPENED_FROM[home]);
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
