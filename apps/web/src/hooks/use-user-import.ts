import { useCallback } from "react";
import { toast } from "sonner";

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
      const id = toast.loading(`Importing ${rows.length} users...`);
      // The key is kept, so the same file finds this import again.
      const lostTrack = () =>
        toast.warning("The connection was lost", {
          id,
          duration: 30_000,
          description:
            "The import may still be running. Import the same file again to see how it is going. Nobody is added twice.",
        });

      const job = await start({
        rows,
        idempotencyKey: importKey.keyFor(rows),
      }).catch((error: unknown) => {
        if (isRefusal(error)) toast.error(error.message, { id });
        else lostTrack();
        return null;
      });
      if (!job) return;

      const outcome = await followImport(
        () =>
          utils.client.userImports.status.query(job, {
            signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
          }),
        ({ done, total }) =>
          toast.loading(`Importing users: ${done} of ${total}`, { id }),
      );
      void utils.users.getTutorManageUsersData.invalidate();
      if (!outcome) {
        lostTrack();
        return;
      }

      importKey.done();
      if (outcome.state === "failed") {
        toast.error("The import stopped. Please try again.", { id });
        return;
      }
      const { imported, failed } = outcome.result;
      if (failed.length === 0) {
        toast.success(`Imported ${imported} users`, { id });
        return;
      }
      toast.warning(`Imported ${imported} users, ${failed.length} failed`, {
        id,
        duration: 30_000,
        description: failed
          .slice(0, 5)
          .map((f) => `Row ${f.row} (${f.email}): ${f.message}`)
          .join("; "),
      });
    },
    [start, utils, importKey],
  );
}
