import { APIError } from "better-auth/api";

import type { Db } from "@tutly/db";

import type { ModuleName } from "./modules";
import { moduleEnabled } from "./modules";

const SWITCH: Record<string, ModuleName> = {
  google: "google_sign_in",
  github: "github_sign_in",
};

interface Request {
  path?: string;
  params?: Record<string, string | undefined>;
  body?: unknown;
}

/** The service somebody comes from, or nothing for a password. */
function serviceOf({ path, params, body }: Request) {
  if (path?.startsWith("/callback/")) return params?.id;
  if (path === "/sign-in/social")
    return (body as { provider?: string } | undefined)?.provider;
}

/** A college decides which other services its people may come from. */
export async function assertWayInIsOpen(
  db: Pick<Db, "user">,
  userId: string,
  request: Request | null | undefined,
) {
  const name = SWITCH[(request && serviceOf(request)) ?? ""];
  if (!name) return;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { organization: { select: { modules: true } } },
  });
  if (moduleEnabled(user?.organization, name)) return;
  throw new APIError("FORBIDDEN", {
    code: "WAY_IN_IS_OFF",
    message: "Your college does not use this way to sign in",
  });
}
