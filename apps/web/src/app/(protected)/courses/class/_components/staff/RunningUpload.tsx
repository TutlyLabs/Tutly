"use client";

import { FileVideo, Upload, X } from "lucide-react";

import { uploads, type VideoUpload } from "@/lib/video-upload/uploads";
import { uploadShare, uploadWords } from "@/lib/video-upload/words";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";

/** A video on its way. The class can be added meanwhile. */
export function RunningUpload({
  upload,
  onRemove,
}: {
  upload: VideoUpload;
  onRemove: () => void;
}) {
  const { id, name, state } = upload;
  const Icon = state === "DONE" ? FileVideo : Upload;
  return (
    <Panel className="mt-2.5 flex items-start gap-3.5 px-4.5 py-4 text-[0.90625rem]">
      <span className="bg-track rounded-box grid size-11 shrink-0 place-items-center">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <b className="block truncate text-[0.96875rem] leading-snug font-semibold">
          {name}
        </b>
        <p className="text-muted-foreground">{uploadWords(upload)}</p>
        {state === "RUNNING" && (
          <>
            <Progress
              value={uploadShare(upload)}
              max={100}
              label="Uploaded"
              className="mt-2.5 mb-2"
            />
            <p>
              Keep this tab open until it is uploaded. You can add the class
              now.
            </p>
          </>
        )}
        {state === "FAILED" && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="bg-track mt-3"
            onClick={() => uploads.retry(id)}
          >
            Try again
          </Button>
        )}
      </div>
      <button
        type="button"
        aria-label="Remove the video"
        onClick={onRemove}
        className="text-muted-foreground hover:text-foreground relative cursor-pointer after:absolute after:-inset-3"
      >
        <X className="size-4.25" aria-hidden />
      </button>
    </Panel>
  );
}
