import type { ReactNode } from "react";

import type { SessionUser } from "@/lib/auth";
import type { ModuleName } from "@tutly/auth/modules";
import { moduleEnabled } from "@tutly/auth/modules";
import { EmptyPage } from "@tutly/ui/empty-page";

/** The pages themselves. An assignment still opens its own playground. */
const PAGES: Partial<Record<string, ModuleName>> = {
  "/playgrounds": "code",
  "/coding-platforms": "code",
  "/coding-platforms/leaderboard": "code",
  "/drive": "files",
};

/** Whoever kept a link to a page the college has switched off gets a sentence. */
export function UsedByCollege({
  user,
  pathname,
  children,
}: {
  user: SessionUser;
  pathname: string;
  children: ReactNode;
}) {
  const part = PAGES[pathname.replace(/\/$/, "")];
  if (!part || moduleEnabled(user.organization, part)) return children;
  return (
    <EmptyPage thing="books" title="Your college does not use this">
      Nothing is lost. It is back as soon as your college switches it on.
    </EmptyPage>
  );
}
