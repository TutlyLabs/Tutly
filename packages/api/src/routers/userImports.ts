import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import type { ImportResult } from "../jobs/import-users";
import { enqueue, getJobStatus } from "../jobs/enqueue";
import { importedUsersSchema, importUsers } from "../jobs/import-users";
import { idempotencyKeySchema } from "../lib/idempotency";
import { createTRPCRouter, staffProcedure } from "../trpc";

export const userImportsRouter = createTRPCRouter({
  start: staffProcedure
    .input(
      z.object({
        rows: importedUsersSchema,
        idempotencyKey: idempotencyKeySchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { id: actorId, organizationId } = ctx.session.user;
      if (!organizationId) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Organization not found",
        });
      }
      const { id, local } = await enqueue(
        importUsers,
        { actorId, rows: input.rows },
        {
          key: JSON.stringify([actorId, input.idempotencyKey ?? randomUUID()]),
          owner: actorId,
        },
      );
      local?.catch(() => undefined);
      return { id };
    }),

  status: staffProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ ctx, input }) => {
      const status = await getJobStatus(
        importUsers,
        input.id,
        ctx.session.user.id,
      );
      if (!status) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Import not found" });
      }
      if (status.state === "completed") {
        return { state: status.state, result: status.result as ImportResult };
      }
      return status;
    }),
});
