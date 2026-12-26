"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSandpack } from "@codesandbox/sandpack-react";

import { addedByEditor, draftOf } from "@/lib/drafts/files";
import type { DraftFiles } from "@/lib/drafts/keeper";
import { newDraftName } from "@/lib/drafts/place";
import { useFeatures } from "@/lib/use-feature";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { toast } from "@tutly/ui/toast";

import { hrefOf } from "../start/kinds";

/** Makes it one of the visitor's own drafts, with what they have changed. */
export function CopyButton({
  template,
  given,
}: {
  template: string;
  given: DraftFiles;
}) {
  const { files } = useSandpack().sandpack;
  const [added] = useState(() => addedByEditor(files, given));
  const { has } = useFeatures();
  const utils = api.useUtils();
  const router = useRouter();
  const save = api.drafts.save.useMutation({
    onSuccess: (_, { place }) => {
      void utils.drafts.list.invalidate();
      toast.done("This copy is yours");
      router.replace(hrefOf(place));
    },
    onError: (error) => toast.failed("make a copy", error),
  });
  if (!has("engagement.playgroundDrafts")) return null;
  return (
    <Button
      disabled={save.isPending || save.isSuccess}
      onClick={() =>
        save.mutate({
          place: { template, name: newDraftName() },
          files: draftOf(files, () => true, added),
          basedOn: null,
        })
      }
    >
      Make a copy
    </Button>
  );
}

/** Whose it is, until there is something to lose. */
export function SharedBy({ name, given }: { name: string; given: DraftFiles }) {
  const { files } = useSandpack().sandpack;
  const { isPending, has } = useFeatures();
  const canCopy = isPending || has("engagement.playgroundDrafts");
  const isChanged = Object.entries(given).some(
    ([path, code]) => files[path]?.code !== code,
  );
  if (!isChanged) return `By ${name}`;
  return canCopy
    ? "Make a copy to keep your changes"
    : "Your changes are not kept";
}
