import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";

import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/client";

import { AWS_BUCKET_NAME, s3Client } from "../s3";
import { RUNS_IN_BROWSER } from "./project";

export const WORK_LIMITS = {
  items: 9,
  title: 80,
  sentence: 160,
  pictureBytes: 600 * 1024,
} as const;

/** One chosen project as kept in `Profile.work`. Its code is in the storage. */
const itemSchema = z.object({
  id: z.string(),
  title: z.string(),
  sentence: z.string(),
  /** The hand-in it comes from; `null` for a playground. */
  submissionId: z.string().nullable(),
  /** Set when the work lives elsewhere and is opened instead of run. */
  link: z.string().nullable(),
  picture: z.string().nullable(),
  showsFeedback: z.boolean(),
});
export type WorkItem = z.infer<typeof itemSchema>;

export function parseWork(value: unknown): WorkItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => itemSchema.safeParse(item).data ?? []);
}

export const HAND_IN = {
  id: true,
  submissionLink: true,
  submissionDate: true,
  overallFeedback: true,
  feedbackSharedById: true,
  _count: { select: { points: true } },
  assignment: {
    select: {
      id: true,
      title: true,
      dueDate: true,
      submissionMode: true,
      course: { select: { title: true } },
      class: { select: { course: { select: { title: true } } } },
    },
  },
} satisfies Prisma.submissionSelect;
export type HandIn = Prisma.submissionGetPayload<{ select: typeof HAND_IN }>;

export const handInsOf = (username: string) =>
  ({
    status: "SUBMITTED",
    enrolledUser: { username },
  }) satisfies Prisma.submissionWhereInput;

/**
 * Other students can read the code of shown work, so it waits until nobody can
 * hand in any more, or without a deadline until it has a score.
 */
export function waitsFor(
  { assignment, _count }: Pick<HandIn, "assignment" | "_count">,
  now: Date,
): "DEADLINE" | "SCORE" | null {
  if (assignment.dueDate) return assignment.dueDate > now ? "DEADLINE" : null;
  return _count.points > 0 ? null : "SCORE";
}

/** `null` when there is nothing to run or open. */
export function kindOf(handIn: HandIn): "CODE" | "LINK" | null {
  if (RUNS_IN_BROWSER.includes(handIn.assignment.submissionMode)) return "CODE";
  return /^https?:\/\//i.test(handIn.submissionLink ?? "") ? "LINK" : null;
}

export const courseOf = ({ assignment }: Pick<HandIn, "assignment">) =>
  (assignment.course ?? assignment.class?.course)?.title ?? null;

interface Owner {
  username: string;
  profile: { work: unknown } | null;
}

/**
 * The chosen projects. Others only get what may be shown right now: the hand-in
 * still exists and its deadline, which staff can move, has passed.
 */
export async function getWork(
  db: Db,
  { username, profile }: Owner,
  { isSelf, showsCollege }: { isSelf: boolean; showsCollege: boolean },
  now = new Date(),
) {
  const items = parseWork(profile?.work);
  const ids = items.flatMap(({ submissionId }) => submissionId ?? []);
  if (items.length === 0) return [];
  const handIns = await db.submission.findMany({
    where: { ...handInsOf(username), id: { in: ids } },
    select: HAND_IN,
  });
  const mentors = await db.user.findMany({
    where: {
      id: { in: handIns.flatMap((handIn) => handIn.feedbackSharedById ?? []) },
    },
    select: { id: true, name: true },
  });

  const shown = items.flatMap((item) => {
    const handIn = handIns.find(({ id }) => id === item.submissionId);
    const isGone = item.submissionId !== null && !handIn;
    const waits = handIn ? waitsFor(handIn, now) : null;
    if (!isSelf && (isGone || waits)) return [];
    const mentor = mentors.find(({ id }) => id === handIn?.feedbackSharedById);
    const feedback = handIn?.overallFeedback?.trim();
    const agreed =
      mentor && feedback ? { text: feedback, by: mentor.name } : null;
    return {
      id: item.id,
      title: item.title,
      sentence: item.sentence,
      link: item.link,
      picture: item.picture,
      feedback: item.showsFeedback ? agreed : null,
      isMarked: (handIn?._count.points ?? 0) > 0,
      assignment: showsCollege ? (handIn?.assignment.title ?? null) : null,
      course: showsCollege && handIn ? courseOf(handIn) : null,
      // Only the owner learns why others do not see it.
      owner: isSelf
        ? {
            isGone,
            waitsFor: waits,
            hasFeedback: Boolean(feedback),
            mentorAgreed: agreed !== null,
            showsFeedback: item.showsFeedback,
          }
        : null,
    };
  });
  return Promise.all(
    shown.map(async ({ picture, ...item }) => ({
      ...item,
      picture: picture && (await pictureUrl(picture, now)),
    })),
  );
}

const HOUR = 60 * 60;

/** The same link for an hour, so that browsers can keep the picture. */
function pictureUrl(key: string, now: Date) {
  const signingDate = new Date(now);
  signingDate.setUTCMinutes(0, 0, 0);
  return getSignedUrl(
    s3Client,
    new GetObjectCommand({ Bucket: AWS_BUCKET_NAME, Key: key }),
    { expiresIn: 2 * HOUR, signingDate },
  );
}

const PICTURE_TYPES = [
  { type: "image/jpeg", ending: "jpg", start: [0xff, 0xd8, 0xff] },
  { type: "image/png", ending: "png", start: [0x89, 0x50, 0x4e, 0x47] },
];

/** `null` when it is not a picture we take. The content decides, not a name. */
export async function savePicture(bytes: Buffer): Promise<string | null> {
  const kind = PICTURE_TYPES.find(({ start }) =>
    start.every((byte, index) => bytes[index] === byte),
  );
  if (!kind) return null;
  const key = `WORK/${crypto.randomUUID()}.${kind.ending}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: AWS_BUCKET_NAME,
      Key: key,
      Body: bytes,
      ContentType: kind.type,
      CacheControl: "private, max-age=3600",
    }),
  );
  return key;
}

export async function deletePicture(key: string): Promise<void> {
  await s3Client.send(
    new DeleteObjectCommand({ Bucket: AWS_BUCKET_NAME, Key: key }),
  );
}
