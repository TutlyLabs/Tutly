import { z } from "zod";

import { ownAssignment, ownWork } from "../lib/own-work";
import { assignmentIdSchema } from "../schemas/common";
import { oneWorkSchema, ownWorkSchema } from "../schemas/student-work";
import { createTRPCRouter, permissionProcedure } from "../trpc";

const student = permissionProcedure("dashboard", "read");

/** The assignments of the caller, never those of somebody else. */
export const studentWorkRouter = createTRPCRouter({
  list: student
    .output(ownWorkSchema)
    .query(({ ctx }) => ownWork(ctx.db, ctx.session.user)),

  one: student
    .input(z.object({ assignmentId: assignmentIdSchema }))
    .output(oneWorkSchema)
    .query(({ ctx, input }) =>
      ownAssignment(ctx.db, ctx.session.user, input.assignmentId),
    ),
});
