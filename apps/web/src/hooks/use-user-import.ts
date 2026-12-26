import { useCallback } from "react";
import { toast } from "@tutly/ui/toast";

import type { RouterInputs } from "@/trpc/react";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { followImport } from "@/lib/follow-import";
import { api } from "@/trpc/react";

type ImportedUser = RouterInputs["userImports"]["start"]["rows"][number];

const ANSWER_WITHIN_MS = 10_000;

/** The server said no, as opposed to an answer that never arrived. */
const isRefusal = (error: unknown): error is Error =>
  error instanceof Error && "data" in error && Boolean(error.data);

/** Starts an import and follows it until it is finished. */
export function useUserImport() {
  const { mutateAsync: start } = api.userImports.start.useMutation({
    onError: () => undefined,
  });
  const utils = api.useUtils();
  const importKey = useIdempotencyKey();

  return useCallback(
    async (rows: ImportedUser[]) => {
      const work = toast.working(`Importing ${rows.length} users`);
      // The key is kept, so the same file finds this import again.
      const lostTrack = () =>
        work.check(
          "The connection was lost",
          "The import may still be running. Import the same file again to see how it is going. Nobody is added twice.",
        );

      const job = await start({
        rows,
        idempotencyKey: importKey.keyFor(rows),
      }).catch((error: unknown) => {
        if (isRefusal(error)) work.failed("start the import", error);
        else lostTrack();
        return null;
      });
      if (!job) return;

      const outcome = await followImport(
        () =>
          utils.client.userImports.status.query(job, {
            signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
          }),
        ({ done, total }) => work.say(`Importing users: ${done} of ${total}`),
      );
      void utils.users.getTutorManageUsersData.invalidate();
      if (!outcome) {
        lostTrack();
        return;
      }

      importKey.done();
      if (outcome.state === "failed") {
        work.failed("finish the import");
        return;
      }
      const { imported, failed } = outcome.result;
      if (failed.length === 0) {
        work.done(`${imported} users imported`);
        return;
      }
      work.check(
        `${imported} users imported, ${failed.length} not`,
        failed
          .slice(0, 5)
          .map((f) => `Row ${f.row} (${f.email}): ${f.message}`)
          .join("; "),
      );
    },
    [start, utils, importKey],
  );
}
