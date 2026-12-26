import type { Db } from "@tutly/db";

import { hashPassword, needsRehash, verifyPassword } from "./password";

/**
 * Replaces an older hash after a sign-in proved the password. The old hash is
 * part of the update's filter, so a password changed meanwhile is left alone.
 */
export async function upgradePasswordHash(
  db: Db,
  userId: string,
  password: string,
): Promise<boolean> {
  const account = await db.account.findFirst({
    where: { userId, providerId: "credential" },
    select: { id: true, password: true },
  });
  if (!account?.password || !needsRehash(account.password)) return false;
  if (!(await verifyPassword({ password, hash: account.password }))) {
    return false;
  }

  const { count } = await db.account.updateMany({
    where: { id: account.id, password: account.password },
    data: { password: await hashPassword(password) },
  });
  return count > 0;
}
