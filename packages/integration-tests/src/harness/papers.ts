import type { Sitting } from "@tutly/api/lib/papers/sitting";
import type { Entered, OpenPaper } from "@tutly/api/lib/papers/write";
import type { Prisma } from "@tutly/db";
import type { Paper, QuestionContent } from "@tutly/utils/papers";
import { db } from "@tutly/db";
import { EMPTY_PAPER, questionSignature } from "@tutly/utils/papers";

import type { Classroom } from "./factories";
import { uid } from "./factories";

export const MINUTE = 60_000;
export const fromNow = (minutes: number) =>
  new Date(Date.now() + minutes * MINUTE);

export const seat = (name: string) => ({
  device: `device-${name}`.padEnd(20, "0"),
  tab: `tab-${name}`.padEnd(20, "0"),
});

export const SECRET = "only-the-teacher-knows";

const options = (...texts: string[]) =>
  texts.map((text, index) => ({ id: `secret-id-${index}`, text }));

export const QUESTIONS: Record<string, QuestionContent> = {
  one: {
    kind: "SINGLE_CHOICE",
    text: "Which one is right?",
    body: { options: options("right", "wrong", "also wrong") },
    answer: { right: ["secret-id-0"], explanation: SECRET },
  },
  several: {
    kind: "MULTIPLE_CHOICE",
    text: "Which two are right?",
    body: { options: options("right", "right too", "wrong") },
    answer: { right: ["secret-id-0", "secret-id-1"], explanation: SECRET },
  },
  blanks: {
    kind: "BLANKS",
    text: "A stack is ___ in, ___ out.",
    body: {},
    answer: {
      blanks: [{ accepted: ["last", SECRET] }, { accepted: ["first"] }],
    },
  },
  match: {
    kind: "MATCH",
    text: "Match them",
    body: {
      left: [
        { id: "secret-left-1", text: "one" },
        { id: "secret-left-2", text: "two" },
      ],
      right: [
        { id: "secret-right-1", text: "eins" },
        { id: "secret-right-2", text: "zwei" },
      ],
    },
    answer: {
      pairs: {
        "secret-left-1": "secret-right-1",
        "secret-left-2": "secret-right-2",
      },
    },
  },
  output: {
    kind: "OUTPUT",
    text: "What does it print?\n```python\nprint(6 * 7)\n```",
    body: {},
    answer: { accepted: ["42"], explanation: SECRET },
  },
  text: {
    kind: "TEXT",
    text: "Why?",
    body: { maxWords: 50 },
    answer: { sample: SECRET },
  },
};

export async function createQuestions(
  room: Pick<Classroom, "organization" | "instructor">,
  contents: QuestionContent[],
) {
  const rows = contents.map((content) => ({
    id: `question-${uid()}`,
    organizationId: room.organization.id,
    createdById: room.instructor.id,
    kind: content.kind,
    text: content.text,
    body: content.body as Prisma.InputJsonValue,
    answer: content.answer as Prisma.InputJsonValue,
    fingerprint: questionSignature(content),
  }));
  await db.question.createMany({ data: rows });
  return rows.map((row) => row.id);
}

export type PaperOptions = Partial<Omit<Paper, "parts">> & {
  kinds?: (keyof typeof QUESTIONS)[];
};

/** Half a mark for every question. */
export async function createPaper(
  room: Pick<Classroom, "organization" | "instructor">,
  { kinds = ["one", "blanks", "match"], ...rest }: PaperOptions = {},
): Promise<Paper> {
  const ids = await createQuestions(
    room,
    kinds.map((kind) => QUESTIONS[kind]!),
  );
  return {
    ...EMPTY_PAPER,
    ...rest,
    parts: [
      {
        id: "part",
        title: "Part A",
        items: ids.map((question, index) => ({
          id: `item-${index}`,
          question,
          points: 50,
        })),
      },
    ],
  };
}

/** Open since five minutes, for an hour, with 30 minutes for each student. */
export async function createTest(
  room: Pick<Classroom, "organization" | "instructor" | "course">,
  {
    opensAt = fromNow(-5),
    closesAt = fromNow(60),
    minutes = 30,
    ...options
  }: PaperOptions & {
    opensAt?: Date | null;
    closesAt?: Date | null;
    minutes?: number | null;
  } = {},
) {
  const paper = await createPaper(room, options);
  return db.attachment.create({
    data: {
      title: `Test ${uid()}`,
      attachmentType: "TEST",
      submissionMode: "EXTERNAL_LINK",
      courseId: room.course.id,
      opensAt,
      dueDate: closesAt,
      minutes,
      paper: paper as unknown as Prisma.InputJsonValue,
    },
    select: { id: true, title: true },
  });
}

/** As if the time of a sitting were over since a while. */
export const letTimeRunOut = (sittingId: string) =>
  db.submission.update({
    where: { id: sittingId },
    data: { editTime: fromNow(-1) },
    select: { id: true },
  });

export const paperOf = (entered: Entered): OpenPaper => {
  if (entered.state !== "WRITING") throw new Error(`Is ${entered.state}`);
  return entered.paper;
};

export const stored = async (sittingId: string) => {
  const row = await db.submission.findUniqueOrThrow({
    where: { id: sittingId },
    omit: { sitting: false },
  });
  return { ...row, sitting: row.sitting as unknown as Sitting };
};

export const kindsOf = (sitting: Sitting) =>
  sitting.log.map(({ kind }) => kind);
