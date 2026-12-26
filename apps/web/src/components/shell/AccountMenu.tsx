"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import {
  ExternalLink,
  LifeBuoy,
  LockKeyhole,
  LogOut,
  Moon,
  Sun,
  UserRound,
} from "lucide-react";
import { toast } from "@tutly/ui/toast";

import { openCrispChat } from "@/components/Crisp";
import BiometricToggle from "@/components/native/BiometricToggle";
import { getAccountLinks } from "@/config/navigation";
import { useLogout } from "@/hooks/use-logout";
import type { SessionUser } from "@/lib/auth";
import { profilePath, profileTarget } from "@/lib/profile-path";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { PersonAvatar } from "@tutly/ui/person-avatar";

const ROLES: Record<SessionUser["role"], string> = {
  STUDENT: "Student",
  MENTOR: "Mentor",
  INSTRUCTOR: "Instructor",
  ADMIN: "Admin",
  SUPER_ADMIN: "Tutly admin",
};

export function AccountMenu({
  user,
  variant,
}: {
  user: SessionUser;
  variant: "row" | "avatar" | "phone";
}) {
  const logout = useLogout();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const college = user.organization?.name;
  const second =
    user.role === "STUDENT" ? (college ?? "Student") : ROLES[user.role];
  const phone = variant === "phone";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account of ${user.name}`}
        className={
          variant === "row"
            ? "hover:bg-soft data-[state=open]:bg-soft flex w-full cursor-pointer items-center gap-2.5 rounded-full py-1.5 pr-3 pl-2 text-left transition-colors duration-150"
            : "relative grid cursor-pointer rounded-full after:absolute after:-inset-1.5"
        }
      >
        <PersonAvatar
          accountId={user.id}
          src={user.image}
          size={phone ? 32 : 34}
        />
        {variant === "row" && (
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold">
              {user.name}
            </span>
            <span className="text-muted-foreground text-micro block truncate leading-tight">
              {second}
            </span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={phone ? "bottom" : "top"}
        align={phone ? "end" : "start"}
        sideOffset={8}
        collisionPadding={12}
        className="w-64"
      >
        <div className="px-3 pt-2 pb-2.5">
          <p className="truncate font-semibold">{user.name}</p>
          <p className="text-muted-foreground text-small truncate">
            {user.email ?? user.username}
          </p>
          <p className="text-muted-foreground text-small truncate">
            {[ROLES[user.role], college].filter(Boolean).join(" · ")}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserRound />
            Edit profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={profilePath(user.username)} target={profileTarget}>
            <ExternalLink />
            Public profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/change-password">
            <LockKeyhole />
            Password
          </Link>
        </DropdownMenuItem>
        {getAccountLinks(user.role).map(({ title, url, icon: Icon }) => (
          <DropdownMenuItem key={url} asChild>
            <Link href={url}>
              <Icon />
              {title}
            </Link>
          </DropdownMenuItem>
        ))}
        {phone && (
          <DropdownMenuItem
            onSelect={(event) => {
              event.preventDefault();
              setTheme(dark ? "light" : "dark");
            }}
          >
            {dark ? <Sun /> : <Moon />}
            {dark ? "Light theme" : "Dark theme"}
          </DropdownMenuItem>
        )}
        <BiometricToggle />
        {phone && (
          <DropdownMenuItem onSelect={() => openCrispChat()}>
            <LifeBuoy />
            Help
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            toast.done("Signing out");
            void logout();
          }}
        >
          <LogOut />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
