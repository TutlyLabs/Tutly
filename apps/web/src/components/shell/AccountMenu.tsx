"use client";

import {
  ExternalLink,
  KeyRound,
  LifeBuoy,
  LogOut,
  Monitor,
  Moon,
  Sun,
  UserRound,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import type { ReactNode } from "react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { cn } from "@tutly/utils";

import { openCrispChat } from "@/components/Crisp";
import BiometricToggle from "@/components/native/BiometricToggle";
import { UserAvatar } from "@/components/UserAvatar";
import { useLogout } from "@/hooks/use-logout";
import type { SessionUser } from "@/lib/auth";

const THEMES = [
  { value: "light", label: "Day", icon: Sun },
  { value: "dark", label: "Evening", icon: Moon },
  { value: "system", label: "Match device", icon: Monitor },
];

function ThemePicker() {
  const { theme, setTheme } = useTheme();
  return (
    <div
      role="group"
      aria-label="Theme"
      className="bg-muted m-1 grid grid-cols-3 gap-1 rounded-lg p-1"
    >
      {THEMES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={theme === value}
          title={label}
          onClick={() => setTheme(value)}
          className={cn(
            "text-muted-foreground hover:text-foreground focus-visible:ring-ring grid h-7 cursor-pointer place-items-center rounded-md outline-none focus-visible:ring-2",
            theme === value &&
              "bg-background text-foreground dark:bg-input shadow-xs",
          )}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}

export function AccountMenu({
  user,
  children,
  side,
}: {
  user: SessionUser;
  children: ReactNode;
  side: "top" | "bottom";
}) {
  const logout = useLogout();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        side={side}
        align={side === "top" ? "start" : "end"}
        sideOffset={8}
        className="w-60 rounded-xl p-1.5"
      >
        <DropdownMenuLabel className="flex items-center gap-2.5 font-normal">
          <UserAvatar src={user.image} name={user.name} size={36} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">
              {user.name}
            </span>
            <span className="text-muted-foreground block truncate text-xs">
              {user.email}
            </span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserRound />
            Edit profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/u/${user.username}`} target="_blank">
            <ExternalLink />
            View public profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/change-password">
            <KeyRound />
            Password
          </Link>
        </DropdownMenuItem>
        <BiometricToggle />
        <DropdownMenuItem onSelect={() => openCrispChat()}>
          <LifeBuoy />
          Help and support
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <ThemePicker />
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => {
            toast.info("Signing out");
            void logout();
          }}
        >
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
