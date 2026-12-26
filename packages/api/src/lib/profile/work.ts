import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";

import type { Db } from "@tutly/db";
import type { Prisma } from "@tutly/db/client";

import type { Viewer } from "./audience";
import { AWS_BUCKET_NAME, s3Client } from "../s3";
import { TEST_RUNNER_SOURCE } from "../test-run-scoring";
import { RUNS_IN_BROWSER } from "./project";

export const WORK_LIMITS = {
  items: 6,
  title: 80,
  sentence: 160,
  learned: 600,
  text: 5000,
  reason: 300,
  pictureBytes: 600 * 1024,
} as const;

/** One chosen project as kept in `Profile.work`. Its code is in the storage. */
const itemSchema = z.object({
  id: z.string(),
  title: z.string(),
  sentence: z.string(),
  learned: z.string(),
  /** Where the student keeps the code. Tutly itself never shows it. */
  codeLink: z.string().nullable(),
  /** The hand-in it comes from, if it is one. */
  submissionId: z.string().nullable(),
  /** Work that is opened instead of run: elsewhere, or a file of the owner. */
  link: z.string().nullable(),
  fileId: z.string().nullable(),
  /** Work that is a text itself, read on its own page. */
  text: z.string().nullable().default(null),
  /** What the code of a project needs to run, such as `static` or `react`. */
  template: z.string().nullable().default(null),
  picture: z.string().nullable(),
  showsFeedback: z.boolean(),
  /** Staff of the college do not want it to be shown. */
  takenDown: z
    .object({ at: z.iso.datetime(), reason: z.string() })
    .nullable()
    .default(null),
});
export type WorkItem = z.infer<typeof itemSchema>;

export function parseWork(value: unknown): WorkItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => itemSchema.safeParse(item).data ?? []);
}

export const skillNames = z.array(z.string()).catch([]);

export const HAND_IN = {
  id: true,
  submissionLink: true,
  submissionDate: true,
  overallFeedback: true,
  feedbackSharedById: true,
  skills: true,
  points: {
    select: {
      category: true,
      score: true,
      maxScore: true,
      source: true,
      createdAt: true,
    },
  },
  assignment: {
    select: {
      id: true,
      title: true,
      dueDate: true,
      staysPrivate: true,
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
 * hand in any more, or without a deadline until it has a score. Staff can also
 * keep an assignment private.
 */
export function waitsFor(
  { assignment, points }: Pick<HandIn, "assignment" | "points">,
  now: Date,
): "COLLEGE" | "DEADLINE" | "SCORE" | null {
  if (assignment.staysPrivate) return "COLLEGE";
  if (assignment.dueDate) return assignment.dueDate > now ? "DEADLINE" : null;
  return points.length > 0 ? null : "SCORE";
}

/** What stands behind a piece of work: a person, or tests that all passed. */
export function proofOf({ points }: Pick<HandIn, "points">) {
  const reviews = points.filter(({ source }) => source !== TEST_RUNNER_SOURCE);
  const tests = points.find(({ source }) => source === TEST_RUNNER_SOURCE);
  return {
    reviewedAt:
      reviews.map(({ createdAt }) => createdAt).sort((a, b) => +b - +a)[0] ??
      null,
    testsPassed: Boolean(tests?.maxScore && tests.score >= tests.maxScore),
  };
}

const FILE_KINDS: Record<string, { kind: FileKind; type: string }> = {
  jpg: { kind: "PICTURE", type: "image/jpeg" },
  jpeg: { kind: "PICTURE", type: "image/jpeg" },
  png: { kind: "PICTURE", type: "image/png" },
  webp: { kind: "PICTURE", type: "image/webp" },
  pdf: { kind: "PDF", type: "application/pdf" },
  mp4: { kind: "VIDEO", type: "video/mp4" },
  webm: { kind: "VIDEO", type: "video/webm" },
};
type FileKind = "PICTURE" | "PDF" | "VIDEO";

/** `null` for files that a browser would not simply show. */
export const fileKindOf = (internalName: string) =>
  FILE_KINDS[internalName.split(".").pop()?.toLowerCase() ?? ""] ?? null;

/** Files the owner has uploaded and not thrown away. */
export const filesOf = (userId: string) =>
  ({
    uploadedById: userId,
    isUploaded: true,
    isArchived: false,
  }) satisfies Prisma.FileWhereInput;

/** `null` when there is nothing to run or open. */
export function kindOf(handIn: HandIn): "CODE" | "LINK" | null {
  if (RUNS_IN_BROWSER.includes(handIn.assignment.submissionMode)) return "CODE";
  return /^https?:\/\//i.test(handIn.submissionLink ?? "") ? "LINK" : null;
}

export const courseOf = ({ assignment }: Pick<HandIn, "assignment">) =>
  (assignment.course ?? assignment.class?.course)?.title ?? null;

interface Owner {
  id: string;
  username: string;
  profile: { work: unknown } | null;
}

/**
 * The chosen projects. Others only get what may be shown right now: the hand-in
 * still exists and its deadline, which staff can move, has passed.
 */
export async function getWork(
  db: Db,
  { id: ownerId, username, profile }: Owner,
  { viewer, showsCollege }: { viewer: Viewer; showsCollege: boolean },
  now = new Date(),
) {
  const isSelf = viewer === "SELF";
  const seesAll = isSelf || viewer === "STAFF";
  const items = parseWork(profile?.work).filter(
    (item) => seesAll || !item.takenDown,
  );
  if (items.length === 0) return [];
  const [handIns, files] = await Promise.all([
    db.submission.findMany({
      where: {
        ...handInsOf(username),
        id: { in: items.flatMap(({ submissionId }) => submissionId ?? []) },
      },
      select: HAND_IN,
    }),
    db.file.findMany({
      where: {
        ...filesOf(ownerId),
        id: { in: items.flatMap(({ fileId }) => fileId ?? []) },
      },
      select: { id: true, fileType: true, internalName: true },
    }),
  ]);
  const mentors = await db.user.findMany({
    where: {
      id: { in: handIns.flatMap((handIn) => handIn.feedbackSharedById ?? []) },
    },
    select: { id: true, name: true },
  });

  const shown = items.map(async (item) => {
    const handIn = handIns.find(({ id }) => id === item.submissionId);
    const file = files.find(({ id }) => id === item.fileId);
    const fileKind = file ? fileKindOf(file.internalName) : null;
    const isGone =
      (item.submissionId !== null && !handIn) ||
      (item.fileId !== null && !fileKind);
    const waits = handIn ? waitsFor(handIn, now) : null;
    if (!isSelf && (isGone || waits)) return null;

    const mentor = mentors.find(({ id }) => id === handIn?.feedbackSharedById);
    const feedback = handIn?.overallFeedback?.trim();
    const agreed =
      mentor && feedback ? { text: feedback, by: mentor.name } : null;
    const [picture, opened] = await Promise.all([
      item.picture && signedLink(item.picture, now),
      file && fileKind
        ? signedLink(
            `${file.fileType}/${file.internalName}`,
            now,
            fileKind.type,
          )
        : item.link,
    ]);
    const isPicture = fileKind?.kind === "PICTURE";
    return {
      id: item.id,
      title: item.title,
      sentence: item.sentence,
      learned: item.learned,
      codeLink: item.codeLink,
      /** `RUN` for code, otherwise what `link` opens. */
      kind: kindOfItem(item, fileKind?.kind),
      text: item.text,
      takenDown: item.takenDown && {
        at: new Date(item.takenDown.at),
        reason: item.takenDown.reason,
      },
      link: opened,
      /** A plain web page. It starts at once, so it can stand in for a picture. */
      isPage: item.template === "static",
      picture: picture ?? (isPicture ? opened : null),
      feedback: item.showsFeedback ? agreed : null,
      ...(handIn ? proofOf(handIn) : { reviewedAt: null, testsPassed: false }),
      madeAt: handIn?.submissionDate ?? null,
      skills: skillNames.parse(handIn?.skills),
      assignment: showsCollege ? (handIn?.assignment.title ?? null) : null,
      course: showsCollege && handIn ? courseOf(handIn) : null,
      // Only the owner learns why others do not see it.
      owner: isSelf
        ? {
            submissionId: item.submissionId,
            isGone,
            waitsFor: waits,
            hasFeedback: Boolean(feedback),
            mentorAgreed: agreed !== null,
            showsFeedback: item.showsFeedback,
          }
        : null,
    };
  });
  return (await Promise.all(shown)).filter((item) => item !== null);
}

type WorkKind = FileKind | "RUN" | "LINK" | "TEXT";

function kindOfItem(
  item: WorkItem,
  fileKind: FileKind | undefined,
): WorkKind {
  if (fileKind) return fileKind;
  if (item.link) return "LINK";
  return item.text ? "TEXT" : "RUN";
}

const HOUR = 60 * 60;

/** The same link for an hour, so that browsers can keep the picture. */
function signedLink(key: string, now: Date, type?: string) {
  const signingDate = new Date(now);
  signingDate.setUTCMinutes(0, 0, 0);
  return getSignedUrl(
    s3Client,
    new GetObjectCommand({
      Bucket: AWS_BUCKET_NAME,
      Key: key,
      // The upload named its own type; a page of code must not open as one.
      ResponseContentType: type,
    }),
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
