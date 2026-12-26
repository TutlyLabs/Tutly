"use client";

import { useRef, useState } from "react";
import { type Editor, useEditorState } from "@tiptap/react";
import { Camera, Clock, ImagePlus, Mic, Paperclip, Trash2 } from "lucide-react";

import { usePlayerState } from "@/components/player/context";
import { useAboveKeyboard } from "@/hooks/use-visible-area";
import { canRecord, type Voice } from "@/lib/voice-recorder";
import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { cn, formatDurationSeconds } from "@tutly/utils";

import { useVoice } from "./use-voice";

/** The one line of tools under a note, on a phone directly on the keyboard. */
export function NoteBar({
  editor,
  knowsTime,
  onFiles,
  onVoice,
}: {
  editor: Editor;
  /** The player says where it is, so a note can carry the time. */
  knowsTime: boolean;
  onFiles: (files: File[]) => void;
  onVoice: (voice: Voice) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const isPhone = useIsMobile();
  const isWriting = useEditorState({
    editor,
    selector: ({ editor: now }) => now.isFocused,
  });
  const { speaking, isAsking, start, finish, discard } = useVoice(onVoice);
  const [hasMicrophone] = useState(canRecord);
  const isOnKeyboard = isPhone && (isWriting || speaking !== null);
  useAboveKeyboard(bar, isOnKeyboard);

  return (
    <div className="-mb-3.5 min-h-15 lg:sticky lg:-bottom-3.5">
      <div
        ref={bar}
        // A tap on a tool leaves the keyboard open.
        onMouseDown={(event) => event.preventDefault()}
        className={cn(
          "flex items-center",
          isOnKeyboard
            ? "bg-background fixed inset-x-0 bottom-0 z-50 h-15 px-3 shadow-[0_-1px_0_var(--line)]"
            : "border-track bg-panel h-15 border-t",
        )}
      >
        {speaking ? (
          <>
            <Tool label="Throw away" Icon={Trash2} onClick={discard} />
            <span
              aria-hidden
              className="mx-1.5 flex h-6 min-w-0 flex-1 items-center justify-end gap-[2.5px] overflow-hidden"
            >
              {speaking.levels.map((level, index) => (
                <span
                  key={index}
                  className="bg-foreground w-[2.5px] shrink-0 rounded-[2px]"
                  style={{ height: 3 + Math.round(level * 19) }}
                />
              ))}
            </span>
            <span
              role="timer"
              aria-label="Recording"
              className="mr-3 text-[0.90625rem] font-semibold tabular-nums"
            >
              {formatDurationSeconds(Math.floor(speaking.seconds))}
            </span>
            <Button size="sm" onClick={finish}>
              Done
            </Button>
          </>
        ) : (
          <>
            {knowsTime && <AddTime editor={editor} />}
            <span className="flex-1" />
            {isPhone ? (
              <FileTool
                label="Photo"
                Icon={Camera}
                accept="image/*"
                capture="environment"
                onFiles={onFiles}
              />
            ) : (
              <FileTool
                label="Picture"
                Icon={ImagePlus}
                accept="image/*"
                onFiles={onFiles}
              />
            )}
            {hasMicrophone && (
              <Tool
                label="Voice note"
                Icon={Mic}
                disabled={isAsking}
                onClick={() => void start()}
              />
            )}
            <FileTool label="File" Icon={Paperclip} onFiles={onFiles} />
          </>
        )}
      </div>
    </div>
  );
}

const TOOL =
  "hover:bg-track grid size-9.5 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150 max-md:size-11.5 disabled:opacity-50";

function Tool({
  label,
  Icon,
  ...props
}: {
  label: string;
  Icon: typeof Mic;
} & React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={TOOL}
      {...props}
    >
      <Icon className="size-4.75" aria-hidden />
    </button>
  );
}

function FileTool({
  label,
  Icon,
  onFiles,
  ...props
}: {
  label: string;
  Icon: typeof Mic;
  onFiles: (files: File[]) => void;
} & Pick<React.ComponentProps<"input">, "accept" | "capture">) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Tool label={label} Icon={Icon} onClick={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        hidden
        multiple={!props.capture}
        {...props}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          // The same file can be chosen again.
          event.target.value = "";
        }}
      />
    </>
  );
}

/** Puts the moment that plays now into the note, and goes on writing there. */
function AddTime({ editor }: { editor: Editor }) {
  const second = usePlayerState((state) => Math.floor(state.positionSec));
  if (second === 0) return null;
  return (
    <Button
      variant="secondary"
      size="sm"
      className="tabular-nums"
      onClick={() =>
        editor
          .chain()
          .focus()
          .insertContent([
            { type: "videoTime", attrs: { second } },
            { type: "text", text: " " },
          ])
          .run()
      }
    >
      <Clock aria-hidden />
      Add {formatDurationSeconds(second)}
    </Button>
  );
}
