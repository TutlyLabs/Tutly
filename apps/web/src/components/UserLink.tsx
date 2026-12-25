import Link from "next/link";
import { cn } from "@tutly/utils";

import { profilePath, profileTarget } from "@/lib/profile-path";

export function UserLink({
  username,
  className,
  children,
  stopPropagation,
  target,
}: {
  username: string;
  className?: string;
  children: React.ReactNode;
  stopPropagation?: boolean;
  target?: "_blank";
}) {
  return (
    <Link
      href={profilePath(username)}
      className={cn("hover:underline", className)}
      target={target && profileTarget}
      onClick={stopPropagation ? (e) => e.stopPropagation() : undefined}
    >
      {children}
    </Link>
  );
}
