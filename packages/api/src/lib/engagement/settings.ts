import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

export interface Settings {
  hiddenFromRankings: boolean;
  nickname: string | null;
}

const select = {
  hiddenFromRankings: true,
  nickname: true,
} as const;

export async function settingsOf(db: Db, userId: string): Promise<Settings> {
  const stored = await db.profile.findUnique({
    where: { userId },
    select,
  });
  return stored ?? { hiddenFromRankings: false, nickname: null };
}

/** Look-alike letters and invisible characters must not get past the checks. */
export const cleanNickname = (nickname: string) =>
  nickname.normalize("NFKC").replace(/\p{C}/gu, "").replace(/\s+/g, " ").trim();

export async function updateSettings(
  db: Db,
  user: { id: string; organizationId: string | null },
  changes: Partial<Settings>,
): Promise<Settings> {
  const data = { ...changes };
  if (data.nickname) {
    data.nickname = cleanNickname(data.nickname);
    if (data.nickname.length < 2) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Choose a nickname with at least two characters",
      });
    }
    await requireFreeNickname(db, user, data.nickname);
  }
  return db.profile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...data },
    update: data,
    select,
  });
}

/** Nobody may appear under the name of someone else in their college. */
async function requireFreeNickname(
  db: Db,
  user: { id: string; organizationId: string | null },
  nickname: string,
) {
  const same = { equals: nickname, mode: "insensitive" } as const;
  const other = await db.user.findFirst({
    where: {
      id: { not: user.id },
      organizationId: user.organizationId,
      OR: [{ name: same }, { username: same }, { profile: { nickname: same } }],
    },
    select: { id: true },
  });
  if (other) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Someone in your college already goes by this name",
    });
  }
}
