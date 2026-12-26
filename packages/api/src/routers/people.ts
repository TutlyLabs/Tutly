import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { SessionUser } from "@tutly/auth/session";

import { requireCourseManageAccess } from "../lib/authorization";
import { checkList, createPeople } from "../lib/people/add";
import { cannotSignIn, everybody } from "../lib/people/everybody";
import {
  findPerson,
  newFirstPassword,
  onePerson,
  savePerson,
} from "../lib/people/one";
import { userIdSchema, usernameSchema } from "../schemas/common";
import {
  cannotSignInInputSchema,
  cannotSignInSchema,
  checkedListSchema,
  checkListSchema,
  createdPeopleSchema,
  createPeopleSchema,
  everybodyInputSchema,
  everybodySchema,
  onePersonSchema,
  savePersonSchema,
} from "../schemas/people";
import { createTRPCRouter, permissionProcedure } from "../trpc";

function collegeOf({ organizationId }: Pick<SessionUser, "organizationId">) {
  if (organizationId) return organizationId;
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "Organization not found",
  });
}

/** The people of a college, for those who run it. */
const staff = permissionProcedure("user", "create");

export const peopleRouter = createTRPCRouter({
  everybody: staff
    .input(everybodyInputSchema)
    .output(everybodySchema)
    .query(({ ctx, input }) =>
      everybody(ctx.db, collegeOf(ctx.session.user), input),
    ),

  cannotSignIn: staff
    .input(cannotSignInInputSchema)
    .output(cannotSignInSchema)
    .query(async ({ ctx, input: { courseId } }) => {
      if (courseId) await requireCourseManageAccess(ctx, courseId);
      return cannotSignIn(ctx.db, collegeOf(ctx.session.user), courseId);
    }),

  one: staff
    .input(z.object({ username: usernameSchema }))
    .output(onePersonSchema)
    .query(async ({ ctx, input }) =>
      onePerson(
        ctx.db,
        await findPerson(ctx.db, collegeOf(ctx.session.user), input),
      ),
    ),

  save: staff.input(savePersonSchema).mutation(async ({ ctx, input }) => {
    const { user } = ctx.session;
    const person = await findPerson(ctx.db, collegeOf(user), { id: input.id });
    if (person.id === user.id && person.role !== input.role) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Somebody else has to change your own role",
      });
    }
    return savePerson(ctx.db, person, input);
  }),

  /** Shown once. The old password stops working. */
  newPassword: staff
    .input(z.object({ id: userIdSchema }))
    .output(z.object({ oneTimePassword: z.string() }))
    .mutation(async ({ ctx, input: { id } }) => {
      const { user } = ctx.session;
      const person = await findPerson(ctx.db, collegeOf(user), { id });
      if (person.id === user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Change your own password on your profile",
        });
      }
      return { oneTimePassword: await newFirstPassword(ctx.db, id) };
    }),

  checkList: staff
    .input(checkListSchema)
    .output(checkedListSchema)
    // A list can be longer than an address, so it is not a query.
    .mutation(({ ctx, input }) =>
      checkList(ctx.db, collegeOf(ctx.session.user), input.rows),
    ),

  create: staff
    .input(createPeopleSchema)
    .output(createdPeopleSchema)
    .mutation(({ ctx, input }) =>
      createPeople(ctx.db, collegeOf(ctx.session.user), input),
    ),
});
