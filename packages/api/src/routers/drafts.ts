import { randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { TRPCContext } from "../trpc";
import {
  isSameOrganization,
  requireAssignmentReadAccess,
  requireUser,
} from "../lib/authorization";
import { ASSIGNMENT_DRAFT, draftFilesSchema, saveDraft } from "../lib/drafts";
import { featuresOfMyCourses, isFeatureOn } from "../lib/engagement/features";
import { assignmentIdSchema } from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const practiceSchema = z.object({
  template: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, "Unknown template"),
  /** Tells several drafts of one template apart. */
  name: z
    .string()
    .regex(/^[a-z0-9]{1,24}$/)
    .optional(),
});
/** An assignment, or free practice in one of the playgrounds. */
const placeSchema = z.union([
  z.object({ assignmentId: assignmentIdSchema }),
  practiceSchema,
]);
type Place = z.infer<typeof placeSchema>;

const FREE_DRAFT = "free:";

function keyOf(place: Place): string {
  if ("assignmentId" in place)
    return `${ASSIGNMENT_DRAFT}${place.assignmentId}`;
  const { template, name } = place;
  return `${FREE_DRAFT}${template}${name ? `:${name}` : ""}`;
}

function placeOf(key: string): Place {
  if (key.startsWith(ASSIGNMENT_DRAFT))
    return { assignmentId: key.slice(ASSIGNMENT_DRAFT.length) };
  const [template = "", name] = key.slice(FREE_DRAFT.length).split(":");
  return { template, name };
}

/** When the student last handed in each of these assignments. */
async function lastHandedIn(ctx: TRPCContext, assignmentIds: string[]) {
  const rows = await ctx.db.submission.groupBy({
    by: ["attachmentId"],
    where: {
      attachmentId: { in: assignmentIds },
      status: "SUBMITTED",
      enrolledUser: { username: requireUser(ctx).username },
    },
    _max: { submissionDate: true },
  });
  return new Map(
    rows.map((row) => [row.attachmentId, row._max.submissionDate]),
  );
}

/** Sharing is no change to the code, so its time stays as it was. */
async function setLink(ctx: TRPCContext, place: Place, shareId: string | null) {
  const own = { userId: requireUser(ctx).id, key: keyOf(place) };
  const draft = await ctx.db.playgroundDraft.findUnique({
    where: { userId_key: own },
    select: { shareId: true, updatedAt: true },
  });
  if (!draft || (shareId && draft.shareId)) return;
  await ctx.db.playgroundDraft.updateMany({
    where: { ...own, shareId: draft.shareId },
    data: { shareId, updatedAt: draft.updatedAt },
  });
}

const FEATURE = "engagement.playgroundDrafts";

/** For an assignment its own course decides, for free practice any course. */
async function hasDrafts(ctx: TRPCContext, place: Place): Promise<boolean> {
  if (!("assignmentId" in place)) {
    const courses = await featuresOfMyCourses(ctx, [FEATURE]);
    return courses.some((course) => course.features.length > 0);
  }
  const assignment = await ctx.db.attachment.findUnique({
    where: { id: place.assignmentId },
    select: { courseId: true, class: { select: { courseId: true } } },
  });
  const { role, organizationId } = requireUser(ctx);
  const courseId = assignment?.courseId ?? assignment?.class?.courseId;
  return isFeatureOn(ctx.db, FEATURE, { role, organizationId, courseId });
}

/** Playground code that has not been handed in. Everyone sees only their own. */
export const draftsRouter = createTRPCRouter({
  /**
   * The saved draft, and whether the screen should use drafts here. The switch
   * is only for the screen: what is already saved can always be read.
   */
  get: protectedProcedure
    .input(z.object({ place: placeSchema }))
    .output(
      z.object({
        isOn: z.boolean(),
        draft: z
          .object({
            files: z.record(z.string(), z.string()),
            version: z.number().int(),
            savedAt: z.date(),
            shareId: z.string().nullable(),
          })
          .nullable(),
      }),
    )
    .query(async ({ ctx, input: { place } }) => {
      const userId = ctx.session.user.id;
      const [stored, isOn] = await Promise.all([
        ctx.db.playgroundDraft.findUnique({
          where: { userId_key: { userId, key: keyOf(place) } },
          select: {
            files: true,
            version: true,
            updatedAt: true,
            shareId: true,
          },
        }),
        hasDrafts(ctx, place),
      ]);
      const draft = stored && {
        files: stored.files as Record<string, string>,
        version: stored.version,
        savedAt: stored.updatedAt,
        shareId: stored.shareId,
      };
      return { isOn, draft };
    }),

  /**
   * To go on where one stopped, newest first. What has been handed in since is
   * finished, so it is left out.
   */
  list: protectedProcedure
    .output(
      z.array(
        z.object({
          key: z.string(),
          place: placeSchema,
          /** From the code itself, `null` while it still has none. */
          title: z.string().nullable(),
          assignment: z
            .object({
              id: z.string(),
              title: z.string(),
              courseId: z.string().nullable(),
              course: z.string().nullable(),
              submissionMode: z.string(),
            })
            .nullable(),
          savedAt: z.date(),
          isShared: z.boolean(),
        }),
      ),
    )
    .query(async ({ ctx }) => {
      const rows = await ctx.db.playgroundDraft.findMany({
        where: { userId: ctx.session.user.id },
        orderBy: { updatedAt: "desc" },
        take: 50,
        select: { key: true, title: true, updatedAt: true, shareId: true },
      });
      const drafts = rows.map((row) => ({ ...row, place: placeOf(row.key) }));
      const ids = drafts.flatMap(({ place }) =>
        "assignmentId" in place ? [place.assignmentId] : [],
      );
      const course = { select: { id: true, title: true } };
      const [assignments, handedIn] = await Promise.all([
        ctx.db.attachment.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            title: true,
            submissionMode: true,
            course,
            class: { select: { course } },
          },
        }),
        lastHandedIn(ctx, ids),
      ]);
      const assignmentOf = (assignmentId: string) => {
        const found = assignments.find(({ id }) => id === assignmentId);
        if (!found) return null;
        const { id, title, submissionMode, class: cls } = found;
        const from = found.course ?? cls?.course;
        return {
          id,
          title,
          submissionMode,
          courseId: from?.id ?? null,
          course: from?.title ?? null,
        };
      };
      return drafts
        .filter(({ place, updatedAt }) => {
          if (!("assignmentId" in place)) return true;
          const finishedAt = handedIn.get(place.assignmentId);
          return !finishedAt || finishedAt < updatedAt;
        })
        .map(({ key, place, title, updatedAt, shareId }) => ({
          key,
          place,
          title,
          // `null` for practice, or when the assignment is gone.
          assignment:
            "assignmentId" in place ? assignmentOf(place.assignmentId) : null,
          savedAt: updatedAt,
          isShared: shareId !== null,
        }));
    }),

  /**
   * Saves the whole playground. Send back the `version` of the last answer as
   * `basedOn`. After `OUTDATED`, load the newer draft and let the student choose.
   */
  save: protectedProcedure
    .input(
      z.object({
        place: placeSchema,
        files: draftFilesSchema,
        basedOn: z.number().int().positive().nullable(),
      }),
    )
    .output(
      z.object({
        status: z.enum(["SAVED", "OUTDATED"]),
        version: z.number().int(),
        savedAt: z.date(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { place, files, basedOn } = input;
      const assignment =
        "assignmentId" in place
          ? await requireAssignmentReadAccess(ctx, place.assignmentId)
          : null;
      return saveDraft(ctx.db, {
        user: ctx.session.user,
        key: keyOf(place),
        assignment,
        files,
        basedOn,
      });
    }),

  /**
   * A link to practice code, for everyone of the same college. Work for an
   * assignment has none, because it would be a link to the solution.
   */
  share: protectedProcedure
    .input(z.object({ place: practiceSchema }))
    .output(z.object({ shareId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const shareId = randomBytes(9).toString("base64url");
      await setLink(ctx, input.place, shareId);
      const draft = await ctx.db.playgroundDraft.findUnique({
        where: {
          userId_key: {
            userId: ctx.session.user.id,
            key: keyOf(input.place),
          },
        },
        select: { shareId: true },
      });
      if (!draft?.shareId)
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Change something first, then there is something to share.",
        });
      return { shareId: draft.shareId };
    }),

  /** The old link stops working; sharing again makes a new one. */
  unshare: protectedProcedure
    .input(z.object({ place: practiceSchema }))
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await setLink(ctx, input.place, null);
      return { ok: true as const };
    }),

  /** What stands behind such a link, as it is right now. */
  shared: protectedProcedure
    .input(z.object({ shareId: z.string().max(40) }))
    .output(
      z.object({
        place: practiceSchema,
        title: z.string().nullable(),
        files: z.record(z.string(), z.string()),
        savedAt: z.date(),
        by: z.object({ name: z.string() }),
        /** One's own link leads back to the draft. */
        isOwn: z.boolean(),
      }),
    )
    .query(async ({ ctx, input: { shareId } }) => {
      const user = requireUser(ctx);
      const draft = await ctx.db.playgroundDraft.findUnique({
        where: { shareId },
        select: {
          key: true,
          title: true,
          files: true,
          updatedAt: true,
          user: { select: { id: true, name: true, organizationId: true } },
        },
      });
      const isOwn = draft?.user.id === user.id;
      const place = placeOf(draft?.key ?? "");
      if (
        !draft ||
        "assignmentId" in place ||
        !(isOwn || isSameOrganization(user, draft.user))
      )
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "This link does not work any more.",
        });
      return {
        place,
        title: draft.title,
        files: draft.files as Record<string, string>,
        savedAt: draft.updatedAt,
        by: { name: draft.user.name },
        isOwn,
      };
    }),

  discard: protectedProcedure
    .input(z.object({ place: placeSchema }))
    .output(okSchema)
    .mutation(async ({ ctx, input }) => {
      await ctx.db.playgroundDraft.deleteMany({
        where: { userId: ctx.session.user.id, key: keyOf(input.place) },
      });
      return { ok: true as const };
    }),
});
