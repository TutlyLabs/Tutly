import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BookOpen,
  Bookmark,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  CodeXml,
  Download,
  FileText,
  Film,
  Gauge,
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
      link("Leaderboard", "/leaderboard", Trophy, {
        all: [{ leaderboard: ["read"] }],
        none: STAFF,
      }),
      TRACKERS,
      CODING_PROFILES,
      link("Statistics", "/statistics", ChartColumn, {
        all: [{ statistics: ["read"] }],
        none: STAFF,
      }),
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
      link("Attendance", "/tutor/attendance", CalendarCheck, {
        all: [{ attendance: ["list"] }],
      }),
      link("Leaderboard", "/tutor/leaderboard", Trophy, {
        all: [{ leaderboard: ["read"] }, { submission: ["list"] }],
      }),
      // Mentors can list videos, but this page exists to re-render them.
      link("Video runs", "/tutor/video-runs", Film, {
        all: [{ video: ["retry"] }],
      }),
    ],
  },
  {
    id: "together",
    title: "Together",
    links: [COMMUNITY, NOTES, BOOKMARKS, PLAYGROUNDS, DRIVE, DOWNLOADS],
  },
  {
    id: "reports",
    title: "Reports",
    folded: true,
    links: [
      link("Glimpse", "/tutor/glimpse", Gauge, {
        all: [{ glimpse: ["read"] }],
      }),
      link("Statistics", "/tutor/statistics", ChartColumn, {
        all: [{ statistics: ["read"] }, { submission: ["list"] }],
      }),
      link("Course report", "/tutor/report", FileText, {
        all: [{ report: ["read"] }],
      }),
    ],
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
      link("API keys", "/tutor/api-keys", KeyRound, {
        all: [{ apiKey: ["list"] }],
      }),
    ],
  },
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
  /** Weekly leagues are on in a course of this person. */
  league?: boolean;
}

const RANKINGS = new Set(["/leaderboard", "/tutor/leaderboard"]);

export function getNavigation(role: Role, flags: NavFlags = {}): NavGroup[] {
  const ctx: PermissionContext = {
    role,
    isAdmin: false,
    adminForCourseIds: [],
  };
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
      .map(({ permission: _permission, ...link }) =>
        flags.league && RANKINGS.has(link.url)
          ? { ...link, title: "League" }
          : link,
      ),
  }));

  const extras: NavLink[] = [
    ...(flags.assistant
      ? [{ title: "AI assistant", url: "/ai", icon: Sparkles }]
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
  learner: [
    "/dashboard",
    "/courses",
    "/assignments",
    "/trackers",
    "/leaderboard",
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
  return picked.length > 0 ? picked : links.slice(0, 4);
}

/** The most specific link wins, so a child page never lights up its parent. */
export function activeLink(
  groups: NavGroup[],
  pathname: string,
): NavLink | undefined {
  return groups
    .flatMap((group) => group.links)
    .filter(({ url }) => pathname === url || pathname.startsWith(`${url}/`))
    .sort((a, b) => b.url.length - a.url.length)[0];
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
