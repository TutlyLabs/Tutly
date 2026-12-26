import { useState } from "react";

import type { CardContent } from "@/components/week/CardCanvas";
import { paint } from "@/components/week/CardCanvas";
import { isNative } from "@/lib/native";
import { saveDataUrl } from "@/lib/native-files";
import { toast } from "@tutly/ui/toast";

const NAME = "my-week.png";

const isDenied = (error: unknown) =>
  error instanceof DOMException && error.name === "NotAllowedError";

/** Makes the file and gives it to the system, or saves it. */
export function useShare(prepare: () => Promise<CardContent>) {
  const [isBusy, setBusy] = useState(false);

  const draw = async () => {
    const canvas = document.createElement("canvas");
    await paint(canvas, await prepare());
    return canvas;
  };
  const run = async (work: () => Promise<void>) => {
    if (isBusy) return;
    setBusy(true);
    try {
      await work();
    } catch {
      toast.failed("make the picture");
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const canvas = await draw();
      await saveDataUrl(canvas.toDataURL("image/png"), NAME);
      if (!isNative()) toast.done("Saved with your downloads");
    });

  const share = () =>
    run(async () => {
      const canvas = await draw();
      if (isNative()) return saveDataUrl(canvas.toDataURL("image/png"), NAME);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("No picture");
      const files = [new File([blob], NAME, { type: blob.type })];
      if (!navigator.canShare?.({ files })) {
        await saveDataUrl(canvas.toDataURL("image/png"), NAME);
        toast.done("Saved. Now you can post it anywhere");
        return;
      }
      try {
        await navigator.share({ files });
      } catch (error) {
        // Making the link took longer than the browser waits after a press.
        if (isDenied(error))
          toast.done("The picture is ready. Press Share again");
      }
    });

  return { isBusy, save, share };
}
