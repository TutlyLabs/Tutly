import { z } from "zod";

import { NoteCategory } from "@tutly/db/browser";
import { Prisma } from "@tutly/db/client";

import {
  requireRecordOwner,
  requireUserInOrganization,
} from "../lib/authorization";
import { countedCourseOf, recordClassNote } from "../lib/engagement/writing";
import { placesOf } from "../lib/saved-places";
import { paginationSchema, toPage } from "../schemas/common";
import { createTRPCRouter, permissionProcedure } from "../trpc";

export const notesRouter = createTRPCRouter({
  updateNote: permissionProcedure("note", "update")
    .input(
      z.object({
        category: z.nativeEnum(NoteCategory),
        description: z.string().nullable(),
        descriptionJson: z.any().nullable().optional(),
        /** Left out, they stay as they are. */
        tags: z.array(z.string()).optional(),
        objectId: z.string(),
        causedObjects: z.record(z.string(), z.string()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const currentUserId = ctx.session.user.id;

      const {
        category,
        description,
        descriptionJson,
        tags,
        objectId,
        causedObjects = {},
      } = input;

      const where = { userId_objectId: { userId: currentUserId, objectId } };
      if (!description && !descriptionJson) {
        if (!tags) {
          const kept = await ctx.db.notes.findUnique({
            where,
            select: { tags: true },
          });
          if (kept?.tags.length) {
            return ctx.db.notes.update({
              where,
              data: { description: null, descriptionJson: Prisma.DbNull },
            });
          }
        }
        // Clearing a note that was never persisted is a no-op, not an error.
        await ctx.db.notes.deleteMany({
          where: { userId: currentUserId, objectId },
        });
        return null;
      }

      const courseId =
        category === "CLASS"
          ? await countedCourseOf(ctx.db, ctx.session.user, objectId)
          : null;
      const before = courseId
        ? await ctx.db.notes.findUnique({
            where,
            select: {
              description: true,
              descriptionJson: true,
              updatedAt: true,
            },
          })
        : null;
      const note = await ctx.db.notes.upsert({
        where,
        create: {
          category,
          description,
          descriptionJson,
          tags,
          userId: currentUserId,
          objectId,
          causedObjects,
        },
        update: {
          description,
          descriptionJson,
          tags,
          causedObjects,
        },
      });

      if (courseId) {
        const place = { courseId, classId: objectId };
        recordClassNote(ctx.db, ctx.session.user, place, before, note);
      }
      return note;
    }),

  getNote: permissionProcedure("note", "read")
    .input(
      z.object({
        userId: z.string(),
        objectId: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      // A note is private to its author; staff may read one in their own org.
      if (input.userId !== ctx.session.user.id) {
        await requireUserInOrganization(ctx, input.userId);
      }
      requireRecordOwner(ctx, { userId: input.userId }, { allowStaff: true });

      return ctx.db.notes.findUnique({
        where: {
          userId_objectId: {
            userId: input.userId,
            objectId: input.objectId,
          },
        },
      });
    }),

  listNotes: permissionProcedure("note", "list")
    .input(
      paginationSchema.extend({
        category: z.nativeEnum(NoteCategory).optional(),
        /** Notes must carry every tag. */
        tags: z.array(z.string()).max(50).default([]),
        search: z.string().trim().max(100).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { category, tags, search, page, limit } = input;
      const own = Prisma.sql`"userId" = ${ctx.session.user.id}`;
      const listed = Prisma.sql`${own}
        and ${category ? Prisma.sql`category = ${category}::"NoteCategory"` : Prisma.sql`true`}
        and ${tags.length > 0 ? Prisma.sql`tags @> ${tags}::text[]` : Prisma.sql`true`}
        and ${
          search
            ? Prisma.sql`strpos(lower(concat_ws(
                ' ', description, array_to_string(tags, ' '),
                (select title from "Class" where id = "objectId"),
                (
                  select string_agg(node #>> '{}', '') from jsonb_path_query(
                    "descriptionJson", 'strict $.**.text', '{}', true
                  ) node
                )
              )), lower(${search})) > 0`
            : Prisma.sql`true`
        }`;

      const [ids, [count], ownTags, categories] = await Promise.all([
        ctx.db.$queryRaw<Array<{ id: string }>>`
          select id from "Notes" where ${listed}
          order by "updatedAt" desc, id desc
          limit ${limit} offset ${(page - 1) * limit}`,
        ctx.db.$queryRaw<Array<{ total: number }>>`
          select count(*)::int as total from "Notes" where ${listed}`,
        ctx.db.$queryRaw<Array<{ tag: string }>>`
          select distinct unnest(tags) as tag from "Notes" where ${own}
          order by tag`,
        ctx.db.notes.groupBy({
          by: ["category"],
          where: { userId: ctx.session.user.id },
          orderBy: { category: "asc" },
        }),
      ]);
      const items = await ctx.db.notes.findMany({
        where: { id: { in: ids.map(({ id }) => id) } },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      });
      const places = await placesOf(ctx.db, ctx.session.user, items);
      const named = items.map((note) => ({
        ...note,
        /** `null` when it is gone, or not open to the user any more. */
        place: places.get(note.objectId) ?? null,
      }));
      return {
        ...toPage(named, count?.total ?? 0, { page, limit }),
        tags: ownTags.map(({ tag }) => tag),
        categories: categories.map((row) => row.category),
      };
    }),

  /** Kept for installed apps; new clients use `listNotes`. */
  getNotes: permissionProcedure("note", "list").query(async ({ ctx }) => {
    return ctx.db.notes.findMany({
      where: {
        userId: ctx.session.user.id,
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }),
});
