import type { Db } from "@tutly/db";

import type { WeekCard } from "../../schemas/planner";
import { createOutboundFetch } from "../outbound";
import { audienceOf, isUnder18 } from "../profile/audience";
import { AWS_S3_URL } from "../s3";
import { firstNameOf } from "../share-key";

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

const askStorage = createOutboundFetch({ service: "Photo", timeoutMs: 5_000 });

/**
 * As text, because a page may not make a picture out of a file from another
 * address. People can set any address as their picture; only ours is asked.
 */
async function loadPhoto(image: string | null): Promise<string | null> {
  if (!image?.startsWith(`${AWS_S3_URL}/`)) return null;
  try {
    const answer = await askStorage(image);
    const type = answer.headers.get("content-type") ?? "";
    if (!answer.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const bytes = Buffer.from(await answer.arrayBuffer());
    if (bytes.length > MAX_PHOTO_BYTES) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * What may stand on a picture that leaves the app. Nobody under 18 is named or
 * shown, and an unknown age counts as under 18.
 */
export async function weekCard(
  db: Db,
  userId: string,
  now = new Date(),
): Promise<WeekCard> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      name: true,
      image: true,
      isProfilePublic: true,
      profile: {
        select: {
          dateOfBirth: true,
          audience: true,
          hiddenSections: true,
          handle: true,
        },
      },
    },
  });
  const born = user.profile?.dateOfBirth ?? null;
  if (!born) return { person: null, isYoung: false, page: null };
  if (isUnder18(born, now)) return { person: null, isYoung: true, page: null };
  const isOpen = audienceOf(user, now) === "ANYONE";
  const handle = user.profile?.handle;
  return {
    person: {
      name: firstNameOf(user.name),
      photo: await loadPhoto(user.image),
    },
    isYoung: false,
    page: isOpen && handle ? `/u/${handle}` : null,
  };
}
