"use client";

import Link from "next/link";
import { useState } from "react";
import { Code2, Search, LayoutGrid, List } from "lucide-react";
import { SiCodeforces, SiCodechef, SiHackerrank } from "react-icons/si";
import { TbBrandLeetcode } from "react-icons/tb";
import type { IconType } from "react-icons";

import { UserAvatar } from "@/components/UserAvatar";
import { UserLink } from "@/components/UserLink";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { PageHeader } from "@tutly/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";

const PLATFORM_META: Record<
  string,
  {
    label: string;
    icon: IconType;
    color: string;
    profileUrl: (handle: string) => string;
  }
> = {
  leetcode: {
    label: "LeetCode",
    icon: TbBrandLeetcode,
    color: "text-warning",
    profileUrl: (h) => `https://leetcode.com/${h}`,
  },
  codeforces: {
    label: "Codeforces",
    icon: SiCodeforces,
    color: "text-primary",
    profileUrl: (h) => `https://codeforces.com/profile/${h}`,
  },
  codechef: {
    label: "CodeChef",
    icon: SiCodechef,
    color: "text-chart-5",
    profileUrl: (h) => `https://codechef.com/users/${h}`,
  },
  hackerrank: {
    label: "HackerRank",
    icon: SiHackerrank,
    color: "text-success",
    profileUrl: (h) => `https://hackerrank.com/profile/${h}`,
  },
  interviewbit: {
    label: "InterviewBit",
    icon: Code2,
    color: "text-chart-4",
    profileUrl: (h) => `https://interviewbit.com/profile/${h}`,
  },
};

type ViewMode = "grid" | "list";

export default function CodingLeaderboardPage() {
  const [search, setSearch] = useState("");
  const [view, setView] = useState<ViewMode>("list");
  const { data: profiles = [], isLoading } =
    api.codingPlatforms.getOrgCodingProfiles.useQuery();

  const filtered = profiles.filter((p) => {
    const q = search.toLowerCase();
    return (
      !q ||
      (p.user.name ?? "").toLowerCase().includes(q) ||
      p.user.username.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Coding profiles"
        description="Profiles your cohort has linked. Visible only to people you share a mentor or course with."
        className="[&_[data-slot=page-header-actions]]:w-full sm:[&_[data-slot=page-header-actions]]:w-auto"
        actions={
          <>
            <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
              <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                placeholder="Search by name or username"
                aria-label="Search profiles"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="bg-muted flex shrink-0 items-center gap-0.5 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setView("grid")}
                className={cn(
                  "grid size-8 cursor-pointer place-items-center rounded-md transition-colors",
                  view === "grid"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
                aria-label="Grid view"
                aria-pressed={view === "grid"}
              >
                <LayoutGrid className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                className={cn(
                  "grid size-8 cursor-pointer place-items-center rounded-md transition-colors",
                  view === "list"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
                aria-label="List view"
                aria-pressed={view === "list"}
              >
                <List className="size-4" />
              </button>
            </div>
          </>
        }
      />

      {isLoading ? (
        <div
          className={cn(
            view === "grid"
              ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              : "space-y-2",
          )}
        >
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton
              key={i}
              className={
                view === "grid" ? "h-[88px] rounded-xl" : "h-14 rounded-lg"
              }
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Code2 />}
            title={search ? "No matching profiles" : "No coding profiles yet"}
            description={
              search
                ? "Try a different name or username."
                : "No one in your cohort has linked their coding profiles yet."
            }
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/profile">Add your coding profiles</Link>
              </Button>
            }
          />
        </Card>
      ) : view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((profile) => (
            <Card key={profile.user.id} className="flex items-center gap-3 p-4">
              <UserLink username={profile.user.username} className="shrink-0">
                <UserAvatar
                  src={profile.user.image}
                  name={profile.user.name ?? profile.user.username}
                  size={40}
                />
              </UserLink>
              <div className="min-w-0 flex-1">
                <UserLink
                  username={profile.user.username}
                  className="text-foreground block truncate text-sm font-medium underline-offset-4 hover:underline"
                >
                  {profile.user.name ?? profile.user.username}
                </UserLink>
                <p className="text-muted-foreground truncate text-xs">
                  @{profile.user.username}
                </p>
                <PlatformIcons handles={profile.handles} className="mt-2" />
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <PlatformTable profiles={filtered} />
      )}

      {!isLoading && filtered.length > 0 && (
        <p className="text-muted-foreground text-center text-xs tabular-nums">
          {filtered.length} {filtered.length === 1 ? "member" : "members"}
          {search && ` matching "${search}"`}
        </p>
      )}
    </div>
  );
}

function PlatformIcons({
  handles,
  className,
}: {
  handles: Record<string, string>;
  className?: string;
}) {
  return (
    <div
      className={cn("flex shrink-0 flex-wrap items-center gap-2", className)}
    >
      {Object.entries(handles).map(([platform, handle]) => {
        const meta = PLATFORM_META[platform];
        if (!meta) return null;
        const Icon = meta.icon;
        return (
          <a
            key={platform}
            href={meta.profileUrl(handle)}
            target="_blank"
            rel="noopener noreferrer"
            title={`${meta.label}: ${handle}`}
            className={cn(
              "bg-muted hover:bg-accent inline-flex size-8 items-center justify-center rounded-lg transition-colors",
              meta.color,
            )}
            aria-label={`${meta.label} profile`}
          >
            <Icon className="size-4" />
          </a>
        );
      })}
    </div>
  );
}

type Profile = {
  user: {
    id: string;
    name: string | null;
    username: string;
    image: string | null;
  };
  handles: Record<string, string>;
};

const PLATFORM_ORDER = [
  "leetcode",
  "codeforces",
  "codechef",
  "hackerrank",
  "interviewbit",
] as const;

function PlatformTable({ profiles }: { profiles: Profile[] }) {
  return (
    <Card className="overflow-hidden">
      <Table className="min-w-[640px]">
        <TableHeader className="bg-muted/40">
          <TableRow className="hover:bg-transparent">
            <TableHead className="px-4">User</TableHead>
            {PLATFORM_ORDER.map((p) => {
              const meta = PLATFORM_META[p]!;
              const Icon = meta.icon;
              return (
                <TableHead key={p} className="text-center">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon className={cn("size-3.5", meta.color)} />
                    <span>{meta.label}</span>
                  </span>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {profiles.map((profile) => (
            <TableRow key={profile.user.id}>
              <TableCell className="px-4">
                <UserLink
                  username={profile.user.username}
                  className="group flex items-center gap-3"
                >
                  <UserAvatar
                    src={profile.user.image}
                    name={profile.user.name ?? profile.user.username}
                    size={32}
                  />
                  <div className="min-w-0">
                    <div className="text-foreground truncate text-sm font-medium underline-offset-4 group-hover:underline">
                      {profile.user.name ?? profile.user.username}
                    </div>
                    <div className="text-muted-foreground truncate text-xs">
                      @{profile.user.username}
                    </div>
                  </div>
                </UserLink>
              </TableCell>
              {PLATFORM_ORDER.map((p) => {
                const handle = profile.handles[p];
                const meta = PLATFORM_META[p]!;
                const Icon = meta.icon;
                return (
                  <TableCell key={p} className="text-center">
                    {handle ? (
                      <a
                        href={meta.profileUrl(handle)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`${meta.label}: ${handle}`}
                        aria-label={`${meta.label} profile of ${profile.user.username}`}
                        className={cn(
                          "bg-muted hover:bg-accent inline-flex size-8 items-center justify-center rounded-lg transition-colors",
                          meta.color,
                        )}
                      >
                        <Icon className="size-4" />
                      </a>
                    ) : (
                      <span
                        aria-hidden
                        className="text-muted-foreground select-none"
                      >
                        —
                      </span>
                    )}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
