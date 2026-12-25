import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  Bookmark,
  Building2,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  CodeXml,
  Download,
  FileText,
  Film,
  FolderOpen,
  Gauge,
  Globe,
  GraduationCap,
  House,
  Inbox,
  KeyRound,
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

const HOME: GatedLink = {
  title: "Home",
  url: "/dashboard",
  icon: House,
  permission: { all: [{ dashboard: ["read"] }] },
};
const CALENDAR: GatedLink = {
  title: "Calendar",
  url: "/schedule",
  icon: CalendarDays,
  permission: { all: [{ schedule: ["list"] }] },
};
const COMMUNITY: GatedLink = {
  title: "Community",
  url: "/community",
  icon: MessagesSquare,
  permission: { all: [{ chat: ["list"] }] },
};
const COURSES: GatedLink = {
  title: "Courses",
  url: "/courses",
  icon: GraduationCap,
  permission: { all: [{ course: ["list"] }] },
};
const PLAYGROUNDS: GatedLink = {
  title: "Playgrounds",
  url: "/playgrounds",
  icon: SquareTerminal,
  permission: { all: [{ sandbox: ["read"] }] },
};
const LIBRARY: GatedLink[] = [
  {
    title: "Notes",
    url: "/notes",
    icon: NotebookPen,
    permission: { all: [{ note: ["list"] }] },
  },
  {
    title: "Bookmarks",
    url: "/bookmarks",
    icon: Bookmark,
    permission: { all: [{ bookmark: ["list"] }] },
  },
  {
    title: "Drive",
    url: "/drive",
    icon: FolderOpen,
    permission: { all: [{ file: ["list"] }] },
  },
  {
    title: "Downloads",
    url: "/downloads",
    icon: Download,
    phoneOnly: true,
    permission: { all: [{ file: ["list"] }] },
  },
];

const LEARNER_NAV: GatedGroup[] = [
  { id: "today", links: [HOME, CALENDAR, COMMUNITY] },
  {
    id: "learn",
    title: "Learn",
    links: [
      COURSES,
      {
        title: "Assignments",
        url: "/assignments",
        icon: ClipboardList,
        permission: { all: [{ assignment: ["list"] }], none: STAFF },
      },
      PLAYGROUNDS,
    ],
  },
  {
    id: "progress",
    title: "Progress",
    links: [
      {
        title: "Statistics",
        url: "/statistics",
        icon: BarChart3,
        permission: { all: [{ statistics: ["read"] }], none: STAFF },
      },
      {
        title: "Leaderboard",
        url: "/leaderboard",
        icon: Trophy,
        permission: { all: [{ leaderboard: ["read"] }], none: STAFF },
      },
      {
        title: "Coding profiles",
        url: "/coding-platforms/leaderboard",
        icon: CodeXml,
        permission: { all: [{ codingProfile: ["list"] }], none: STAFF },
      },
    ],
  },
  { id: "library", title: "Library", links: LIBRARY },
];

const STAFF_NAV: GatedGroup[] = [
  { id: "today", links: [HOME, CALENDAR, COMMUNITY] },
  {
    id: "teach",
    title: "Teach",
    links: [
      COURSES,
      {
        title: "Assignments",
        url: "/tutor/assignments",
        icon: ClipboardList,
        permission: { all: [{ assignment: ["evaluate"] }] },
      },
      {
        title: "Submissions",
        url: "/tutor/assignments/submissions",
        icon: Inbox,
        permission: { all: [{ submission: ["list"] }] },
      },
      {
        title: "Attendance",
        url: "/tutor/attendance",
        icon: CalendarCheck,
        permission: { all: [{ attendance: ["list"] }] },
      },
      {
        title: "Video runs",
        url: "/tutor/video-runs",
        icon: Film,
        // Mentors can list videos, but this console exists to re-render them.
        permission: { all: [{ video: ["retry"] }] },
      },
    ],
  },
  {
    id: "insights",
    title: "Insights",
    links: [
      {
        title: "Glimpse",
        url: "/tutor/glimpse",
        icon: Gauge,
        permission: { all: [{ glimpse: ["read"] }] },
      },
      {
        title: "Statistics",
        url: "/tutor/statistics",
        icon: BarChart3,
        permission: {
          all: [{ statistics: ["read"] }, { submission: ["list"] }],
        },
      },
      {
        title: "Reports",
        url: "/tutor/report",
        icon: FileText,
        permission: { all: [{ report: ["read"] }] },
      },
      {
        title: "Leaderboard",
        url: "/tutor/leaderboard",
        icon: Trophy,
        permission: {
          all: [{ leaderboard: ["read"] }, { submission: ["list"] }],
        },
      },
    ],
  },
  {
    id: "people",
    title: "People",
    links: [
      {
        title: "Users",
        url: "/tutor/manage-users",
        icon: UsersRound,
        permission: { all: [{ user: ["list"] }] },
      },
      {
        title: "Activity",
        url: "/tutor/activity",
        icon: Activity,
        permission: { all: [{ user: ["list"] }] },
      },
    ],
  },
  {
    id: "library",
    title: "Library",
    folded: true,
    links: [...LIBRARY, PLAYGROUNDS],
  },
  {
    id: "workspace",
    title: "Workspace",
    folded: true,
    links: [
      {
        title: "API keys",
        url: "/tutor/api-keys",
        icon: KeyRound,
        permission: { all: [{ apiKey: ["list"] }] },
      },
    ],
  },
];

const CONSOLE_NAV: GatedGroup[] = [
  {
    id: "console",
    links: [
      {
        title: "Overview",
        url: "/super-admin",
        icon: House,
        permission: { all: [{ organization: ["list"] }] },
      },
      {
        title: "Organizations",
        url: "/super-admin/organizations",
        icon: Building2,
        permission: { all: [{ organization: ["list"] }] },
      },
      {
        title: "Users",
        url: "/super-admin/users",
        icon: UsersRound,
        permission: { all: [{ user: ["list"] }] },
      },
      {
        title: "Domains",
        url: "/super-admin/domains",
        icon: Globe,
        permission: { all: [{ domain: ["list"] }] },
      },
    ],
  },
];

const IS_CONSOLE: PermissionCheck = { all: [{ organization: ["list"] }] };
const IS_STAFF: PermissionCheck = { all: [{ submission: ["list"] }] };

export interface NavFlags {
  integrations?: boolean;
  assistant?: boolean;
}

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
      .map(({ permission: _permission, ...link }) => link),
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
    const workspace = groups.find((group) => group.id === "workspace");
    if (workspace) workspace.links.push(...extras);
    else groups.push({ id: "workspace", title: "Tools", links: extras });
  }

  return groups.filter((group) => group.links.length > 0);
}

const TAB_URLS = {
  learner: ["/dashboard", "/courses", "/assignments", "/community"],
  staff: [
    "/dashboard",
    "/tutor/assignments/submissions",
    "/courses",
    "/community",
  ],
};

/** The four destinations that fit in the phone tab bar next to "More". */
export function getTabs(groups: NavGroup[]): NavLink[] {
  const links = groups.flatMap((group) => group.links);
  const staff = links.some((link) => link.url.startsWith("/tutor"));
  const picked = TAB_URLS[staff ? "staff" : "learner"].flatMap(
    (url) => links.find((link) => link.url === url) ?? [],
  );
  return picked.length > 0 ? picked : links.slice(0, 4);
}

/** The most specific link wins, so a child page never lights up its parent. */
export function activeUrl(groups: NavGroup[], pathname: string) {
  return groups
    .flatMap((group) => group.links)
    .map((link) => link.url)
    .filter((url) => pathname === url || pathname.startsWith(`${url}/`))
    .sort((a, b) => b.length - a.length)[0];
}
