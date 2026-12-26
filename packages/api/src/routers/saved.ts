import { TRPCError } from "@trpc/server";

import { savedList } from "../lib/saved-list";
import { okSchema } from "../schemas/engagement";
import { savedInput, savedSchema, setTagsInput } from "../schemas/saved";
import { createTRPCRouter, permissionProcedure } from "../trpc";

export const savedRouter = createTRPCRouter({
  /** Notes and bookmarks in one list. */
  list: permissionProcedure("note", "list")
    .input(savedInput)
    .output(savedSchema)
    .query(({ ctx, input }) => savedList(ctx.db, ctx.session.user, input)),

  /** Changes the tags of a note and leaves its text and its place alone. */
  setTags: permissionProcedure("note", "update")
    .input(setTagsInput)
    .output(okSchema)
    .mutation(async ({ ctx, input: { objectId, tags } }) => {
      const where = { userId: ctx.session.user.id, objectId };
      const note = await ctx.db.notes.findFirst({
        where,
        select: { id: true, updatedAt: true },
      });
      if (!note) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Note not found" });
      }
      await ctx.db.notes.update({
        where: { id: note.id },
        data: { tags: [...new Set(tags)], updatedAt: note.updatedAt },
      });
      return { ok: true as const };
    }),
});
