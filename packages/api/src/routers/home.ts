import { getStudentHome } from "../lib/student-home";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const homeRouter = createTRPCRouter({
  student: protectedProcedure.query(({ ctx }) =>
    getStudentHome(ctx.db, ctx.session.user.username),
  ),
});
