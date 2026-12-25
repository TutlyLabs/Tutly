"use client";

import {
  ChevronDown,
  ExternalLink,
  LifeBuoy,
  LockIcon,
  LogOut,
  UserIcon,
} from "lucide-react";
// import {  Settings } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { toast } from "@tutly/ui/toast";
import type { SessionUser } from "@/lib/auth";

import { Avatar, AvatarFallback, AvatarImage } from "@tutly/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { useLogout } from "@/hooks/use-logout";
import BiometricToggle from "@/components/native/BiometricToggle";
import { openCrispChat } from "@/components/Crisp";
import { profilePath, profileTarget } from "@/lib/profile-path";
import { useIsMobile } from "@tutly/hooks";

interface UserMenuProps {
  user: SessionUser;
}

export function UserMenu({ user }: UserMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const logout = useLogout();
  const isMobile = useIsMobile();

  return (
    <div className="relative">
      <DropdownMenu onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="hover:bg-accent inline-flex cursor-pointer items-center gap-1 rounded-full p-0.5 pr-1.5 transition-colors"
            aria-label="User menu"
          >
            <Avatar className="h-8 w-8 rounded-full">
              <AvatarImage
                src={user.image ?? "/placeholder.jpg"}
                alt={user.name ?? user.username}
              />
              <AvatarFallback className="text-xs font-medium">
                {user.name
                  ? user.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                  : user.username.slice(0, 2)}
              </AvatarFallback>
            </Avatar>
            <ChevronDown
              className="text-muted-foreground h-3.5 w-3.5 transition-transform duration-200"
              style={{ transform: isOpen ? "rotate(180deg)" : "rotate(0deg)" }}
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="bg-background border-border w-56 rounded-lg border shadow-lg"
          side="bottom"
          align="end"
          sideOffset={4}
        >
          <DropdownMenuLabel className="p-0 font-normal">
            <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
              <Avatar className="h-7 w-7 rounded-full">
                <AvatarImage
                  src={user.image ?? "/placeholder.jpg"}
                  alt={user.name}
                />
                <AvatarFallback className="rounded-full">
                  {user.name
                    ?.split(" ")
                    .map((n) => n[0])
                    .join("")}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">{user.name}</span>
                <span className="text-muted-foreground truncate text-xs">
                  {user.email}
                </span>
              </div>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <Link href="/profile">
              <DropdownMenuItem className="flex cursor-pointer items-center gap-2">
                <UserIcon className="h-5 w-5" />
                Edit Profile
              </DropdownMenuItem>
            </Link>
            <Link href={profilePath(user.username)} target={profileTarget}>
              <DropdownMenuItem className="flex cursor-pointer items-center gap-2">
                <ExternalLink className="h-5 w-5" />
                View Public Profile
              </DropdownMenuItem>
            </Link>
            <Link href={`/change-password`}>
              <DropdownMenuItem className="flex cursor-pointer items-center gap-2">
                <LockIcon className="h-5 w-5" />
                Manage Password
              </DropdownMenuItem>
            </Link>
            {/* {user.role === "STUDENT" && (
              <a href="/certificate">
                <DropdownMenuItem className="flex items-center gap-2 cursor-pointer">
                  <GrCertificate className="w-5 h-5" />
                  Certificate
                </DropdownMenuItem>
              </a>
            )} */}

            {/* <a href="/sessions">
              <DropdownMenuItem
                className="flex items-center gap-2 cursor-pointer"
              >
                <Settings className="w-5 h-5" />
                Security Settings
              </DropdownMenuItem>
            </a> */}
            {/* <DropdownMenuItem className="flex items-center gap-2 cursor-pointer">
              <Bell className="w-5 h-5" />
              Notifications
            </DropdownMenuItem> */}
            {/* {!isStandalone && deferredPrompt && (
              <DropdownMenuItem
                className="flex items-center gap-2 cursor-pointer"
                onClick={handleInstallClick}
              >
                <Download className="w-5 h-5" />
                Install App
              </DropdownMenuItem>
            )} */}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <BiometricToggle />
          {isMobile && (
            <DropdownMenuItem
              className="flex cursor-pointer items-center gap-2"
              onClick={() => openCrispChat()}
            >
              <LifeBuoy className="h-5 w-5" />
              Help & Support
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={async () => {
              toast.done("Signing out");
              await logout();
            }}
            className="flex cursor-pointer items-center gap-2 text-red-600"
          >
            <LogOut className="h-5 w-5" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* <AlertDialog open={showOpenInAppDialog} onOpenChange={setShowOpenInAppDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Open in App</AlertDialogTitle>
            <AlertDialogDescription>
              The app has been installed successfully. Would you like to open it now?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay on Web</AlertDialogCancel>
            <AlertDialogAction onClick={handleOpenInApp}>Open App</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog> */}
    </div>
  );
}
