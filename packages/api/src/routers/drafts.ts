import { z } from "zod";

import type { TRPCContext } from "../trpc";
import { requireAssignmentReadAccess, requireUser } from "../lib/authorization";
import { ASSIGNMENT_DRAFT, draftFilesSchema, saveDraft } from "../lib/drafts";
import { featuresOfMyCourses, isFeatureOn } from "../lib/engagement/features";
import { assignmentIdSchema } from "../schemas/common";
import { okSchema } from "../schemas/engagement";
import { createTRPCRouter, protectedProcedure } from "../trpc";

/** An assignment, or free practice in one of the playgrounds. */
const placeSchema = z.union([
  z.object({ assignmentId: assignmentIdSchema }),
  z.object({
    template: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, "Unknown template"),
  }),
]);

const keyOf = (place: z.infer<typeof placeSchema>) =>
  "assignmentId" in place
    ? `${ASSIGNMENT_DRAFT}${place.assignmentId}`
    : `free:${place.template}`;

const FEATURE = "engagement.playgroundDrafts";

/** For an assignment its own course decides, for free practice any course. */
async function hasDrafts(
  ctx: TRPCContext,
  place: z.infer<typeof placeSchema>,
): Promise<boolean> {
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
          })
          .nullable(),
      }),
    )
    .query(async ({ ctx, input: { place } }) => {
      const userId = ctx.session.user.id;
      const [stored, isOn] = await Promise.all([
        ctx.db.playgroundDraft.findUnique({
          where: { userId_key: { userId, key: keyOf(place) } },
          select: { files: true, version: true, updatedAt: true },
        }),
        hasDrafts(ctx, place),
      ]);
      const draft = stored && {
        files: stored.files as Record<string, string>,
        version: stored.version,
        savedAt: stored.updatedAt,
      };
      return { isOn, draft };
    }),

  /** Newest first, to continue where one stopped. */
  list: protectedProcedure
    .output(
      z.array(
        z.object({
          key: z.string(),
          assignment: z
            .object({
              id: z.string(),
              title: z.string(),
              courseId: z.string().nullable(),
            })
            .nullable(),
          savedAt: z.date(),
        }),
      ),
    )
    .query(async ({ ctx }) => {
      const drafts = await ctx.db.playgroundDraft.findMany({
        where: { userId: ctx.session.user.id },
        orderBy: { updatedAt: "desc" },
        take: 50,
        select: { key: true, updatedAt: true },
      });
      const assignmentIdOf = (key: string) =>
        key.startsWith(ASSIGNMENT_DRAFT)
          ? key.slice(ASSIGNMENT_DRAFT.length)
          : null;
      const assignments = await ctx.db.attachment.findMany({
        where: {
          id: { in: drafts.flatMap(({ key }) => assignmentIdOf(key) ?? []) },
        },
        select: { id: true, title: true, courseId: true },
      });
      return drafts.map(({ key, updatedAt }) => ({
        key,
        savedAt: updatedAt,
        // `null` for free practice, or when the assignment is gone.
        assignment:
          assignments.find(({ id }) => id === assignmentIdOf(key)) ?? null,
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
