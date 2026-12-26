import { TRPCError } from "@trpc/server";
import { z } from "zod";

import {
  deleteWork,
  readSandpackTemplate,
  readSubmission,
  readWork,
  writeWork,
} from "@tutly/storage";

import type { PlatformScore } from "../lib/coding-platforms";
import type { Project } from "../lib/profile/project";
import type { HandIn, WorkItem } from "../lib/profile/work";
import type { SandpackTemplate } from "../lib/template-policy";
import type { TRPCContext } from "../trpc";
import { getPlatformScores } from "../lib/coding-platforms";
import { idempotentId, withLock } from "../lib/idempotency";
import { toMessage } from "../lib/notifications/message";
import { canTakeDown, openProfile, textOrNull } from "../lib/profile/page";
import {
  projectOf,
  projectProblem,
  projectSchema,
} from "../lib/profile/project";
import { firstThat, rankForStart, START } from "../lib/profile/start";
import {
  courseOf,
  deletePicture,
  fileKindOf,
  filesOf,
  getWork,
  HAND_IN,
  handInsOf,
  kindOf,
  parseWork,
  proofOf,
  savePicture,
  skillNames,
  waitsFor,
  WORK_LIMITS,
} from "../lib/profile/work";
import { locatorFrom, locatorSelect } from "../lib/storage-locator";
import { createTRPCRouter, protectedProcedure, publicProcedure } from "../trpc";

type User = NonNullable<NonNullable<TRPCContext["session"]>["user"]>;
type Ctx = TRPCContext & { session: { user: User } };

const id = z.string().max(40);
const title = z.string().trim().min(1).max(WORK_LIMITS.title);
const sentence = z.string().trim().max(WORK_LIMITS.sentence);
const learned = z.string().trim().max(WORK_LIMITS.learned);
const writtenText = z.string().trim().min(1).max(WORK_LIMITS.text);
const link = z.url({ protocol: /^https?$/ }).max(2048);

function refuse(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

function notFound(): never {
  throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
}

async function myHandIn(ctx: Ctx, submissionId: string): Promise<HandIn> {
  const handIn = await ctx.db.submission.findFirst({
    where: { ...handInsOf(ctx.session.user.username), id: submissionId },
    select: HAND_IN,
  });
  if (!handIn) notFound();
  const waits = waitsFor(handIn, new Date());
  if (waits === "COLLEGE")
    refuse("Your college keeps work for this assignment private");
  if (waits === "DEADLINE")
    refuse("You can show this work once its deadline has passed");
  if (waits === "SCORE") refuse("You can show this work once it has a score");
  return handIn;
}

async function projectOfHandIn(ctx: Ctx, handIn: HandIn): Promise<Project> {
  const [{ data }, assignment] = await Promise.all([
    ctx.db.submission.findUniqueOrThrow({
      where: { id: handIn.id },
      select: { data: true },
    }),
    ctx.db.attachment.findUniqueOrThrow({
      where: { id: handIn.assignment.id },
      select: locatorSelect,
    }),
  ]);
  const locator = locatorFrom(assignment);
  const [template, files] = await Promise.all([
    readSandpackTemplate(locator),
    readSubmission(locator, handIn.id),
  ]);
  return projectOf(
    handIn.assignment.submissionMode,
    template as SandpackTemplate | null,
    // Early hand-ins kept their files in the row.
    files ?? (data as Record<string, unknown> | null) ?? {},
  );
}

function requireSound(project: Project) {
  const problem = projectProblem(project);
  if (problem) refuse(problem);
  return project;
}

async function offersOf(ctx: Ctx) {
  const handIns = await ctx.db.submission.findMany({
    where: handInsOf(ctx.session.user.username),
    select: HAND_IN,
    orderBy: { submissionDate: "desc" },
    distinct: ["attachmentId"],
    take: 200,
  });
  const now = new Date();
  return handIns.flatMap((handIn) => {
    const kind = kindOf(handIn);
    if (!kind) return [];
    const offer = {
      submissionId: handIn.id,
      title: handIn.assignment.title,
      course: courseOf(handIn),
      handedInAt: handIn.submissionDate,
      ...proofOf(handIn),
      kind,
      /** A plain page can be shown before it is chosen. */
      isPage: handIn.assignment.submissionMode === "HTML_CSS_JS",
      skills: skillNames.parse(handIn.skills),
      waitsFor: waitsFor(handIn, now),
    };
    return { handIn, offer };
  });
}

async function hasSomethingToShow(ctx: Ctx, handIn: HandIn) {
  if (kindOf(handIn) === "LINK") return true;
  try {
    return projectProblem(await projectOfHandIn(ctx, handIn)) === null;
  } catch (error) {
    // Files in a shape that nobody can run. An outage is not one of these.
    if (error instanceof z.ZodError) return false;
    throw error;
  }
}

/** Changes the list as it is now, so two open tabs do not undo each other. */
function changeWork(
  ctx: Pick<Ctx, "db">,
  userId: string,
  change: (items: WorkItem[]) => WorkItem[],
) {
  return withLock(ctx.db, ["profile-work", userId], async (tx) => {
    const profile = await tx.profile.findUnique({
      where: { userId },
      select: { work: true },
    });
    const work = change(parseWork(profile?.work));
    await tx.profile.upsert({
      where: { userId },
      create: { userId, work },
      update: { work },
      select: { id: true },
    });
    return work;
  });
}

const saveProject = (ctx: Ctx, workId: string, project: Project) =>
  writeWork(ctx.session.user.id, workId, JSON.stringify(requireSound(project)));

async function changeItem(
  ctx: Ctx,
  workId: string,
  change: Partial<WorkItem>,
  userId = ctx.session.user.id,
) {
  await changeWork(ctx, userId, (items) => {
    if (!items.some((item) => item.id === workId)) notFound();
    return items.map((item) =>
      item.id === workId ? { ...item, ...change } : item,
    );
  });
}

async function myItem(ctx: Ctx, workId: string): Promise<WorkItem> {
  const profile = await ctx.db.profile.findUnique({
    where: { userId: ctx.session.user.id },
    select: { work: true },
  });
  const item = parseWork(profile?.work).find((each) => each.id === workId);
  return item ?? notFound();
}

/**
 * A hand-in, the files of a playground, a picture, PDF or video the owner has
 * uploaded, something that lives elsewhere, or a text.
 */
const sourceSchema = z.union([
  z.object({ submissionId: z.string() }),
  z.object({ project: projectSchema }),
  z.object({ fileId: z.string() }),
  z.object({ link }),
  z.object({ text: writtenText }),
]);

async function requireShowableFile(ctx: Ctx, fileId: string) {
  const file = await ctx.db.file.findFirst({
    where: { ...filesOf(ctx.session.user.id), id: fileId },
    select: { internalName: true },
  });
  if (!file) notFound();
  if (!fileKindOf(file.internalName))
    refuse("Choose a picture, a PDF or a video (MP4 or WebM)");
}

/** The projects people choose to show on their profile. */
export const portfolioRouter = createTRPCRouter({
  /** The owner's own list, with the reason when others do not see an entry. */
  work: protectedProcedure.query(async ({ ctx }) => {
    const { id: userId, username } = ctx.session.user;
    const profile = await ctx.db.profile.findUnique({
      where: { userId },
      select: { work: true },
    });
    return getWork(
      ctx.db,
      { id: userId, username, profile },
      { viewer: "SELF", showsCollege: true },
    );
  }),

  /** Hand-ins to choose from, the latest one of each assignment. */
  handIns: protectedProcedure.query(async ({ ctx }) =>
    (await offersOf(ctx)).map(({ offer }) => offer),
  ),

  /** What a first page can start with: the best hand-ins that show something. */
  start: protectedProcedure.query(async ({ ctx }) => {
    const best = rankForStart(await offersOf(ctx), ({ offer }) => offer);
    const found = await firstThat(
      best.slice(0, START.looked),
      START.shown,
      (of) => hasSomethingToShow(ctx, of.handIn),
    );
    return found.map(({ offer }) => offer);
  }),

  /** The code of an own hand-in, to look at it before choosing. */
  handInProject: protectedProcedure
    .input(z.object({ submissionId: z.string() }))
    .query(async ({ ctx, input }) => {
      const handIn = await myHandIn(ctx, input.submissionId);
      if (kindOf(handIn) !== "CODE") notFound();
      return requireSound(await projectOfHandIn(ctx, handIn));
    }),

  add: protectedProcedure
    .input(
      z.object({
        source: sourceSchema,
        title: title.optional(),
        sentence: sentence.default(""),
        learned: learned.default(""),
        codeLink: link.nullable().default(null),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { source } = input;
      const userId = ctx.session.user.id;
      const handIn =
        "submissionId" in source
          ? await myHandIn(ctx, source.submissionId)
          : null;
      if ("fileId" in source) await requireShowableFile(ctx, source.fileId);
      const kind = handIn && kindOf(handIn);
      if (handIn && !kind) refuse("This work has no files to run");

      const item: WorkItem = {
        id: crypto.randomUUID().slice(0, 8),
        title:
          input.title ??
          handIn?.assignment.title.slice(0, WORK_LIMITS.title) ??
          "My project",
        sentence: input.sentence,
        learned: input.learned,
        codeLink: input.codeLink,
        submissionId: handIn?.id ?? null,
        link:
          "link" in source
            ? source.link
            : kind === "LINK"
              ? (handIn?.submissionLink ?? null)
              : null,
        fileId: "fileId" in source ? source.fileId : null,
        text: "text" in source ? source.text : null,
        template: null,
        picture: null,
        showsFeedback: false,
        takenDown: null,
      };
      const project =
        "project" in source
          ? source.project
          : handIn && kind === "CODE"
            ? await projectOfHandIn(ctx, handIn)
            : null;
      if (project) {
        item.template = project.template;
        await saveProject(ctx, item.id, project);
      }
      try {
        await changeWork(ctx, ctx.session.user.id, (items) => {
          if (items.length >= WORK_LIMITS.items)
            refuse(`You can show up to ${WORK_LIMITS.items} projects`);
          if (
            item.submissionId &&
            items.some((other) => other.submissionId === item.submissionId)
          )
            refuse("This work is already on your profile");
          return [...items, item];
        });
      } catch (error) {
        if (project) await deleteWork(userId, item.id).catch(() => undefined);
        throw error;
      }
      return { id: item.id };
    }),

  edit: protectedProcedure
    .input(
      z.object({
        id,
        title: title.optional(),
        sentence: sentence.optional(),
        learned: learned.optional(),
        codeLink: link.nullable().optional(),
        /** Only for work that is a text. */
        text: writtenText.optional(),
        /** Shows what the mentor wrote, once the mentor agrees as well. */
        showsFeedback: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input: { id: workId, ...change } }) => {
      if (change.text && !(await myItem(ctx, workId)).text)
        refuse("This work is not a text");
      const given = Object.fromEntries(
        Object.entries(change).filter(([, value]) => value !== undefined),
      );
      await changeItem(ctx, workId, given);
    }),

  /** Replaces the code: a playground's files, or the hand-in as it is now. */
  update: protectedProcedure
    .input(z.object({ id, project: projectSchema.optional() }))
    .mutation(async ({ ctx, input }) => {
      const item = await myItem(ctx, input.id);
      if (item.link || item.fileId || item.text)
        refuse("This work is opened, it has no code to replace");
      const project = item.submissionId
        ? await projectOfHandIn(ctx, await myHandIn(ctx, item.submissionId))
        : input.project;
      if (!project) refuse("Send the files of the project");
      await saveProject(ctx, item.id, project);
      await changeItem(ctx, item.id, { template: project.template });
    }),

  setPicture: protectedProcedure
    .input(
      z.object({
        id,
        /** JPEG or PNG, base64. `null` removes the picture. */
        picture: z
          .base64()
          .max(Math.ceil((WORK_LIMITS.pictureBytes * 4) / 3) + 4)
          .nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const before = await myItem(ctx, input.id);
      const picture =
        input.picture &&
        (await savePicture(Buffer.from(input.picture, "base64")));
      if (input.picture && !picture) refuse("Choose a JPEG or PNG picture");
      await changeItem(ctx, input.id, { picture: picture || null });
      if (before.picture)
        await deletePicture(before.picture).catch(() => undefined);
    }),

  /** The order to show. Every project has to be in the list once. */
  arrange: protectedProcedure
    .input(z.object({ ids: z.array(id).max(WORK_LIMITS.items) }))
    .mutation(async ({ ctx, input: { ids } }) => {
      await changeWork(ctx, ctx.session.user.id, (items) => {
        const ordered = ids.flatMap(
          (each) => items.find((item) => item.id === each) ?? [],
        );
        if (new Set(ordered).size !== items.length)
          refuse("Your projects have changed. Reload the page and try again.");
        return ordered;
      });
    }),

  remove: protectedProcedure
    .input(z.object({ id }))
    .mutation(async ({ ctx, input }) => {
      const item = await myItem(ctx, input.id);
      await changeWork(ctx, ctx.session.user.id, (items) =>
        items.filter((other) => other.id !== item.id),
      );
      await Promise.allSettled([
        item.link || item.fileId || item.text
          ? null
          : deleteWork(ctx.session.user.id, item.id),
        item.picture && deletePicture(item.picture),
      ]);
    }),

  /** What a person has done on coding sites. Asked for on its own: the sites are slow. */
  coding: publicProcedure
    .input(z.object({ address: z.string().max(200) }))
    .query(async ({ ctx, input }) => {
      const open = await openProfile(ctx, input.address);
      if (!open?.shows.has("links")) return [];
      const handles = Object.entries(
        (open.person.profile?.professionalProfiles ?? {}) as object,
      ).filter((pair): pair is [string, string] =>
        Boolean(textOrNull(pair[1])),
      );
      const scores = await getPlatformScores(Object.fromEntries(handles));
      return handles.map(([platform, handle]) => {
        const score = scores[platform] as PlatformScore | null | undefined;
        return {
          platform,
          handle,
          solved: score?.problemCount || null,
          rating: score?.currentRating || null,
        };
      });
    }),

  /** The code of one project, for whoever may see it on the profile. */
  run: publicProcedure
    .input(z.object({ address: z.string().max(200), id }))
    .query(async ({ ctx, input }) => {
      const open = await openProfile(ctx, input.address);
      if (!open?.shows.has("projects")) notFound();
      const { person, viewer } = open;
      const work = await getWork(ctx.db, person, {
        viewer,
        showsCollege: false,
      });
      const item = work.find((each) => each.id === input.id);
      if (item?.kind !== "RUN") notFound();
      const project = await readWork(person.id, item.id).catch(notFound);
      return projectSchema.parse(JSON.parse(project));
    }),

  /**
   * Hides a piece of work from everyone but its owner and staff. The owner
   * reads the reason. `null` shows it again.
   */
  setTakenDown: protectedProcedure
    .input(
      z.object({
        address: z.string().max(200),
        id,
        reason: z.string().trim().min(3).max(WORK_LIMITS.reason).nullable(),
      }),
    )
    .mutation(async ({ ctx, input: { address, id: workId, reason } }) => {
      const open = await openProfile(ctx, address);
      if (!open || !canTakeDown(ctx, open.viewer, open.person)) notFound();
      const takenDown = reason
        ? { at: new Date().toISOString(), reason }
        : null;
      await changeItem(ctx, workId, { takenDown }, open.person.id);
    }),

  /** A visitor found something that should not be there. Staff look at it. */
  report: publicProcedure
    .input(z.object({ address: z.string().max(200), id }))
    .mutation(async ({ ctx, input }) => {
      const open = await openProfile(ctx, input.address);
      const work = open?.shows.has("projects")
        ? parseWork(open.person.profile?.work)
        : [];
      const item = work.find((each) => each.id === input.id);
      if (!open || !item) notFound();
      const { person } = open;
      if (!person.organizationId) return;

      const staff = await ctx.db.user.findMany({
        where: {
          organizationId: person.organizationId,
          role: { in: ["INSTRUCTOR", "ADMIN"] },
          disabledAt: null,
        },
        select: { id: true },
        orderBy: { createdAt: "asc" },
        take: 20,
      });
      const day = new Date().toISOString().slice(0, 10);
      const address = person.profile?.handle ?? person.username;
      await ctx.db.notification.createMany({
        data: staff.map(({ id: userId }) => ({
          // However often it is reported, staff hear of it once a day.
          id: idempotentId(userId, "portfolio:report", `${item.id}:${day}`),
          intendedForId: userId,
          eventType: "CUSTOM_MESSAGE" as const,
          mediumSent: "NOTIFICATION" as const,
          message: toMessage(
            "Work was reported",
            `Please look at "${item.title}" by ${person.name}`,
          ),
          customLink: `/u/${address}`,
        })),
        skipDuplicates: true,
      });
    }),
});
