"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { ChevronLeft, Moon, Search, Sun } from "lucide-react";

import { Bell } from "./Bell";
import { TopTimer } from "@/components/focus/SmallTimer";
import { StreakButton } from "@/components/streak/StreakButton";
import { firstName } from "@/lib/first-name";
import { greeting } from "@/lib/greeting";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@tutly/utils";

import { AccountMenu } from "./AccountMenu";
import { Brand } from "./Brand";

export const ROUND =
  "bg-soft hover:bg-(--quiet-hover) relative grid size-10.5 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-0.5";

export function TopBar({
  user,
  title,
  back,
  home,
  isHome,
  onSearch,
}: {
  user: SessionUser;
  title: string;
  back?: string;
  home: string;
  isHome: boolean;
  onSearch: () => void;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  return (
    <header className="shrink-0 pt-[env(safe-area-inset-top)] pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] md:pr-10 md:pl-7">
      <div
        data-slot="topbar"
        className="mx-auto flex h-15 items-center gap-3.5 md:h-20 md:gap-2.5"
      >
        {!back && (
          <Brand
            href={home}
            logo={user.organization?.logo}
            className="md:hidden"
          />
        )}
        <div
          className={cn(
            "mr-auto min-w-0 items-center gap-2 text-base font-semibold md:text-[1.1875rem] md:font-[550] md:tracking-[-0.015em]",
            back ? "flex" : "hidden md:flex",
          )}
        >
          {back && (
            <Link
              href={back}
              aria-label={`Back to ${title}`}
              className="relative -ml-1.5 grid size-8 shrink-0 place-items-center rounded-full after:absolute after:-inset-1.5"
            >
              <ChevronLeft className="size-6 md:size-5" aria-hidden />
            </Link>
          )}
          {isHome ? (
            <h1 className="truncate">
              {greeting()}, {firstName(user.name)}
            </h1>
          ) : (
            <p className="truncate">{title}</p>
          )}
        </div>
        {!back && <span className="mr-auto md:hidden" />}
        <TopTimer />
        <StreakButton isStudent={user.role === "STUDENT"} />

        <button
          type="button"
          onClick={onSearch}
          aria-label="Search"
          aria-keyshortcuts="Meta+K Control+K"
          className={cn(ROUND, "hidden md:grid")}
        >
          <Search className="size-5.25" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setTheme(dark ? "light" : "dark")}
          aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
          className={cn(ROUND, "hidden md:grid")}
        >
          {dark ? (
            <Sun className="size-5.25" aria-hidden />
          ) : (
            <Moon className="size-5.25" aria-hidden />
          )}
        </button>
        <Bell />
        <span className="flex md:hidden">
          <AccountMenu user={user} variant="phone" />
        </span>
      </div>
    </header>
  );
}
