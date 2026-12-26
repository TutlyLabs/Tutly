import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";

import type { Prisma } from "@tutly/db/browser";
import type { QuestionContent } from "@tutly/utils/papers";
import {
  countBlanks,
  fingerprintOf,
  PAPER_LIMITS,
  questionProblems,
} from "@tutly/utils/papers";

import type { PaginationInput } from "../../schemas/common";
import type {
  ImportQuestions,
  QuestionFilter,
  SaveQuestion,
} from "../../schemas/questions";
import type { TRPCContext } from "../../trpc";
import { toPage } from "../../schemas/common";
import { readQuestion } from "../../schemas/papers";
import { requireStaff } from "../authorization";

/** Teachers of one college share their questions, unless one is kept private. */
function requireBank(ctx: TRPCContext) {
  const user = requireStaff(ctx);
  if (!user.organizationId)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Questions belong to an organisation, and you are in none",
    });
  const visible = {
    organizationId: user.organizationId,
    OR: [{ isShared: true }, { createdById: user.id }],
  } satisfies Prisma.QuestionWhereInput;
  return { user, organizationId: user.organizationId, visible };
}

const SHOWN = {
  id: true,
  kind: true,
  text: true,
  body: true,
  points: true,
  subject: true,
  topic: true,
  difficulty: true,
  outcome: true,
  level: true,
  isShared: true,
  archivedAt: true,
  createdAt: true,
  createdById: true,
  createdBy: { select: { name: true } },
} satisfies Prisma.QuestionSelect;

const whereOf = (
  visible: Prisma.QuestionWhereInput,
  userId: string,
  filter: QuestionFilter,
): Prisma.QuestionWhereInput => ({
  AND: [visible],
  archivedAt: filter.isArchived ? { not: null } : null,
  ...(filter.onlyMine && { createdById: userId }),
  ...(filter.subject && { subject: filter.subject }),
  ...(filter.topic && { topic: filter.topic }),
  ...(filter.kind && { kind: filter.kind }),
  ...(filter.difficulty && { difficulty: filter.difficulty }),
  ...(filter.search && {
    OR: (["text", "topic", "subject"] as const).map((field) => ({
      [field]: { contains: filter.search, mode: "insensitive" as const },
    })),
  }),
});

const NEWEST = [{ createdAt: "desc" as const }, { id: "asc" as const }];

export async function listQuestions(
  ctx: TRPCContext,
  { page, limit, ...filter }: PaginationInput & QuestionFilter,
) {
  const { user, visible } = requireBank(ctx);
  const where = whereOf(visible, user.id, filter);
  const [rows, total] = await Promise.all([
    ctx.db.question.findMany({
      where,
      select: SHOWN,
      orderBy: NEWEST,
      skip: (page - 1) * limit,
      take: limit,
    }),
    ctx.db.question.count({ where }),
  ]);
  const usedIn = await testsWith(
    ctx,
    rows.map(({ id }) => id),
  );
  return toPage(
    rows.map(({ createdBy, createdById, ...row }) => ({
      ...row,
      isMine: createdById === user.id,
      author: createdBy?.name ?? null,
      tests: usedIn.get(row.id)?.length ?? 0,
      /** When a test with it opened, the last one. */
      usedAt: lastOf(usedIn.get(row.id) ?? []),
    })),
    total,
    { page, limit },
  );
}

/** Every question that fits, to put a whole topic into a test at once. */
export async function chooseQuestions(
  ctx: TRPCContext,
  filter: QuestionFilter,
) {
  const { user, visible } = requireBank(ctx);
  return ctx.db.question.findMany({
    where: whereOf(visible, user.id, filter),
    select: { id: true, points: true, kind: true, text: true },
    orderBy: NEWEST,
    take: PAPER_LIMITS.items,
  });
}

/** What there is to filter by. */
export async function bankTopics(ctx: TRPCContext) {
  const { visible } = requireBank(ctx);
  const rows = await ctx.db.question.groupBy({
    by: ["subject", "topic"],
    where: { AND: [visible], archivedAt: null },
    _count: true,
    orderBy: [{ subject: "asc" }, { topic: "asc" }],
  });
  return rows.map(({ subject, topic, _count }) => ({
    subject,
    topic,
    questions: _count,
  }));
}

export interface UsedIn {
  id: string;
  title: string;
  /** Somebody has written it already. */
  isStarted: boolean;
  opensAt: Date | null;
}

const lastOf = (tests: UsedIn[]) =>
  tests.reduce<Date | null>(
    (last, { isStarted, opensAt }) =>
      isStarted && opensAt && (!last || opensAt > last) ? opensAt : last,
    null,
  );

async function testsWith(
  ctx: TRPCContext,
  ids: string[],
): Promise<Map<string, UsedIn[]>> {
  if (ids.length === 0) return new Map();
  const rows = await ctx.db.$queryRaw<(UsedIn & { question: string })[]>`
    select used.question, a.id, a.title, a."opensAt",
      exists (select 1 from submission s where s."attachmentId" = a.id)
        as "isStarted"
    from "Attachment" a
    cross join lateral (
      select distinct item->>'question' as question
      from jsonb_path_query(a.paper, '$.parts[*].items[*]') item
    ) used
    where a."attachmentType" = 'TEST' and a.paper is not null
      and used.question = any(${ids})
    order by a."createdAt" desc`;
  const byQuestion = new Map<string, UsedIn[]>();
  for (const { question, ...test } of rows)
    byQuestion.set(question, [...(byQuestion.get(question) ?? []), test]);
  return byQuestion;
}

export async function getQuestion(ctx: TRPCContext, id: string) {
  const { user, visible } = requireBank(ctx);
  const row = await ctx.db.question.findFirst({
    where: { id, AND: [visible] },
    select: { ...SHOWN, answer: true },
  });
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Question not found" });
  const { kind, text, body, answer, createdBy, createdById, ...about } = row;
  return {
    ...about,
    content: readQuestion({ kind, text, body, answer }),
    isMine: createdById === user.id,
    author: createdBy?.name ?? null,
    tests: (await testsWith(ctx, [id])).get(id) ?? [],
  };
}

/* -------------------------------------------------------------------------- */
/* Saving                                                                     */
/* -------------------------------------------------------------------------- */

const asJson = (value: unknown) => value as Prisma.InputJsonValue;

const columnsOf = (content: QuestionContent) => ({
  kind: content.kind,
  text: content.text,
  body: asJson(content.body),
  answer: asJson(content.answer),
  fingerprint: fingerprintOf(content),
});

/** What a student has answered has to stay where it was. */
const shapeOf = ({ kind, text, body }: QuestionContent) =>
  JSON.stringify([
    kind,
    countBlanks(text),
    ...("options" in body ? [body.options.map(({ id }) => id).sort()] : []),
    ...("left" in body
      ? [
          body.left.map(({ id }) => id).sort(),
          body.right.map(({ id }) => id).sort(),
        ]
      : []),
  ]);

export type SavedQuestion =
  | { state: "SAVED"; id: string; isNew: boolean; recount: UsedIn[] }
  /** Students have answered it: ask for `fix` or `copy`. */
  | { state: "ANSWERED"; tests: UsedIn[] };

export async function saveQuestion(
  ctx: TRPCContext,
  { id, content: given, mode, ...about }: SaveQuestion,
): Promise<SavedQuestion> {
  const { user, organizationId, visible } = requireBank(ctx);
  const content = given as QuestionContent;
  const problems = questionProblems(content);
  if (problems.length > 0)
    throw new TRPCError({ code: "BAD_REQUEST", message: problems.join(". ") });

  const create = async () => {
    const made = await ctx.db.question.create({
      data: {
        ...about,
        ...columnsOf(content),
        organizationId,
        createdById: user.id,
      },
      select: { id: true },
    });
    return { state: "SAVED" as const, id: made.id, isNew: true, recount: [] };
  };
  if (!id) return create();

  const before = await ctx.db.question.findFirst({
    where: { id, AND: [visible] },
    select: {
      kind: true,
      text: true,
      body: true,
      answer: true,
      createdById: true,
    },
  });
  if (!before)
    throw new TRPCError({ code: "NOT_FOUND", message: "Question not found" });
  // The question of a colleague stays as it is.
  const isOwn = before.createdById === user.id || user.role !== "INSTRUCTOR";
  if (!isOwn || mode === "copy") return create();

  const old = readQuestion(before);
  const hasChanged = JSON.stringify(old) !== JSON.stringify(content);
  const tests = ((await testsWith(ctx, [id])).get(id) ?? []).filter(
    ({ isStarted }) => isStarted,
  );
  if (hasChanged && tests.length > 0) {
    if (!mode) return { state: "ANSWERED", tests };
    if (shapeOf(old) !== shapeOf(content))
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "Students have answered this question, so nothing can be added to it or taken away. Save it as a new question",
      });
  }
  await ctx.db.question.update({
    where: { id },
    data: { ...about, ...columnsOf(content) },
    select: { id: true },
  });
  return {
    state: "SAVED",
    id,
    isNew: false,
    recount: hasChanged ? tests : [],
  };
}

/** Archived questions stay in the tests that have them. */
export async function archiveQuestions(
  ctx: TRPCContext,
  { ids, isArchived }: { ids: string[]; isArchived: boolean },
) {
  const { user, organizationId } = requireBank(ctx);
  const { count } = await ctx.db.question.updateMany({
    where: {
      id: { in: ids },
      organizationId,
      ...(user.role === "INSTRUCTOR" && { createdById: user.id }),
    },
    data: { archivedAt: isArchived ? new Date() : null },
  });
  return { count };
}

/* -------------------------------------------------------------------------- */
/* Import                                                                     */
/* -------------------------------------------------------------------------- */

/** Which of these the bank has already, by `fingerprintOf`. */
export async function findDoubles(ctx: TRPCContext, fingerprints: string[]) {
  const { visible } = requireBank(ctx);
  const rows = await ctx.db.question.findMany({
    where: {
      AND: [visible],
      fingerprint: { in: fingerprints },
      archivedAt: null,
    },
    select: { id: true, fingerprint: true },
    distinct: ["fingerprint"],
  });
  return rows;
}

export interface ImportResult {
  importId: string;
  /** In the order they were sent, for putting them into a test at once. */
  added: { id: string; points: number }[];
  /** Places of the questions that were left out, from 0. */
  doubles: number[];
  refused: { index: number; problems: string[] }[];
}

/** Takes what is right and says why the rest was left out. */
export async function importQuestions(
  ctx: TRPCContext,
  { questions, isShared, withDoubles }: ImportQuestions,
): Promise<ImportResult> {
  const { user, organizationId } = requireBank(ctx);
  const importId = randomUUID();
  const refused: ImportResult["refused"] = [];
  const doubles: number[] = [];

  const fingerprints = questions.map(({ content }) =>
    fingerprintOf(content as QuestionContent),
  );
  const known = new Set(
    withDoubles
      ? []
      : (await findDoubles(ctx, fingerprints)).map((row) => row.fingerprint),
  );
  const now = Date.now();
  const rows = questions.flatMap(({ content: given, ...about }, index) => {
    const content = given as QuestionContent;
    const problems = questionProblems(content);
    const fingerprint = fingerprints[index]!;
    if (problems.length > 0) {
      refused.push({ index, problems });
      return [];
    }
    if (known.has(fingerprint)) {
      doubles.push(index);
      return [];
    }
    if (!withDoubles) known.add(fingerprint);
    return [
      {
        ...about,
        ...columnsOf(content),
        id: randomUUID(),
        organizationId,
        createdById: user.id,
        isShared,
        importId,
        // Lists sort by this, so the first of the file stands on top.
        createdAt: new Date(now - index),
      },
    ];
  });
  await ctx.db.question.createMany({ data: rows });
  return {
    importId,
    added: rows.map(({ id, points }) => ({ id, points })),
    doubles,
    refused,
  };
}

/** Takes a whole import back. Questions that are in a test stay there. */
export async function undoImport(ctx: TRPCContext, importId: string) {
  const { user, organizationId } = requireBank(ctx);
  const rows = await ctx.db.question.findMany({
    where: { importId, organizationId, createdById: user.id },
    select: { id: true },
  });
  const ids = rows.map(({ id }) => id);
  const used = await testsWith(ctx, ids);
  const { count } = await ctx.db.question.deleteMany({
    where: { id: { in: ids.filter((id) => !used.has(id)) } },
  });
  return { removed: count, kept: used.size };
}
