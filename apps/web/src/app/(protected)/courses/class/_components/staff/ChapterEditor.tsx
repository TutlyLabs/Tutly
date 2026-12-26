"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";

import type { ClassVideo } from "@/components/player/ClassPlayer";
import { usePlayer, usePlayerState } from "@/components/player/context";
import { TimeButton } from "@/components/player/TimeButton";
import { isTyping } from "@/components/player/use-player-keys";
import { chapterWords } from "@/lib/chapter-words";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { cn, formatDurationSeconds } from "@tutly/utils";
import {
  chaptersAsText,
  cleanTitle,
  MAX_CHAPTER_TITLE,
  parseChapters,
  parseTime,
  tidyChapters,
  type Chapter,
} from "@tutly/utils/chapters";

/** One chapter that is written now. `was` is the place it had before. */
interface Draft {
  was: number | null;
  time: string;
  title: string;
  /** Where its line stands. It does not move while somebody types. */
  before: number;
}

function useSetChapters(classId: string, videoId: string) {
  const utils = api.useUtils();
  const show = (chapters: Chapter[]) =>
    utils.classes.getClassDetails.setData({ id: classId }, (details) =>
      details?.video.id === videoId
        ? { ...details, video: { ...details.video, chapters } }
        : details,
    );
  const set = api.classPage.setChapters.useMutation({ onSuccess: show });
  return {
    isSaving: set.isPending,
    save: async (chapters: Chapter[], doing: string) => {
      try {
        await set.mutateAsync({ classId, chapters });
        return true;
      } catch (error) {
        toast.failed(doing, error);
        return false;
      }
    },
  };
}

/** Chapters of the recording, for those who run the course. */
export function ChapterEditor({
  classId,
  video,
}: {
  classId: string;
  video: ClassVideo;
}) {
  const { chapters, can } = video;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [list, setList] = useState<string | null>(null);
  const { save, isSaving } = useSetChapters(classId, video.id);

  if (list !== null) {
    return (
      <ChapterList
        text={list}
        hasSome={chapters.length > 0}
        isSaving={isSaving}
        onChange={setList}
        onCancel={() => setList(null)}
        onSave={async (next) => {
          if (await save(next, "save the chapters")) setList(null);
        }}
      />
    );
  }

  const start = (second: number | null) =>
    setDraft({
      was: null,
      time: second === null ? "" : formatDurationSeconds(second),
      title: "",
      before: second === null ? chapters.length : placeOf(chapters, second),
    });
  const remove = async (chapter: Chapter) => {
    const next = chapters.filter(({ at }) => at !== chapter.at);
    if (await save(next, "delete the chapter")) {
      // An open line stays between the same two.
      setDraft((now) =>
        now && chapters.indexOf(chapter) < now.before
          ? { ...now, before: now.before - 1 }
          : now,
      );
      toast.deleted("chapter", {
        undo: () => save(chapters, "bring the chapter back"),
      });
    }
  };
  const saveDraft = async (chapter: Chapter) => {
    const others = chapters.filter(({ at }) => at !== draft?.was);
    // At the same second the new one stays.
    const next = tidyChapters([chapter, ...others]);
    if (await save(next, "save the chapter")) setDraft(null);
  };
  const form = draft && (
    <DraftLine key="draft" draft={draft} onChange={setDraft} />
  );
  const ready = draft && chapterOf(draft);

  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !isSaving) void saveDraft(ready);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setDraft(null);
      }}
    >
      {chapters.length === 0 && !draft ? (
        <p className="text-muted-foreground m-auto max-w-58 py-8 text-center">
          <b className="text-foreground text-item block">No chapters yet</b>
          {can.jumpToChapter
            ? "Students jump to the part they need."
            : "Students see the times, but cannot jump there."}
          {can.resume && (
            <span className="block max-lg:hidden">
              Press N while you watch.
            </span>
          )}
        </p>
      ) : (
        <ol className="-mx-1">
          {chapters.map((chapter, index) => [
            draft?.before === index && form,
            chapter.at !== draft?.was && (
              <li
                key={chapter.at}
                className="flex min-h-10.5 items-center gap-2.5 px-1.5"
              >
                <TimeButton
                  second={chapter.at}
                  canJump={can.jumpToChapter}
                  className="bg-track w-15 shrink-0 py-0.75 text-center"
                />
                <button
                  type="button"
                  title="Change it"
                  onClick={() =>
                    setDraft({
                      was: chapter.at,
                      time: formatDurationSeconds(chapter.at),
                      title: chapter.title,
                      before: index,
                    })
                  }
                  className="min-w-0 flex-1 cursor-pointer py-1.5 text-left leading-[1.3] font-[550] underline-offset-4 hover:underline"
                >
                  {chapter.title}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${chapter.title}`}
                  disabled={isSaving}
                  onClick={() => void remove(chapter)}
                  className="text-muted-foreground hover:text-foreground relative cursor-pointer after:absolute after:-inset-3"
                >
                  <X className="size-3.75" aria-hidden />
                </button>
              </li>
            ),
          ])}
          {draft && draft.before >= chapters.length && form}
        </ol>
      )}
      <Footer>
        {draft ? (
          <>
            <Button
              type="button"
              variant="secondary"
              className="bg-track"
              onClick={() => setDraft(null)}
            >
              Cancel
            </Button>
            <Button disabled={!ready || isSaving}>Save</Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="secondary"
              className="bg-track"
              onClick={() => setList(chaptersAsText(chapters))}
            >
              {chapters.length > 0 ? "Edit as a list" : "Paste a list"}
            </Button>
            {can.resume ? (
              <AddHere onAdd={start} />
            ) : (
              <Button type="button" onClick={() => start(null)}>
                <Plus />
                Add a chapter
              </Button>
            )}
          </>
        )}
      </Footer>
    </form>
  );
}

const placeOf = (chapters: Chapter[], second: number) => {
  const index = chapters.findIndex(({ at }) => at >= second);
  return index === -1 ? chapters.length : index;
};

function chapterOf({ time, title }: Draft): Chapter | null {
  const at = parseTime(time);
  return at !== null && cleanTitle(title) ? { at, title } : null;
}

/** The buttons stay in sight below a long list. */
const Footer = ({ children }: { children: React.ReactNode }) => (
  <div className="bg-panel sticky -bottom-3.5 -mx-0.5 mt-auto -mb-3.5 flex gap-2 pt-3.5 pb-3.5 *:min-w-0 *:flex-1 *:px-2.5">
    {children}
  </div>
);

const isAddKey = (event: KeyboardEvent) =>
  event.key.toLowerCase() === "n" &&
  !event.defaultPrevented &&
  !(event.ctrlKey || event.metaKey || event.altKey) &&
  !isTyping(event.target);

function AddHere({ onAdd }: { onAdd: (second: number) => void }) {
  const player = usePlayer();
  const second = usePlayerState((state) => Math.floor(state.positionSec));
  const button = useRef<HTMLButtonElement>(null);
  const add = useRef(onAdd);
  useEffect(() => {
    add.current = onAdd;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Behind another tab nobody would see the new line.
      if (!isAddKey(event) || !button.current?.offsetParent) return;
      event.preventDefault();
      add.current(Math.floor(player.getState().positionSec));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [player]);
  return (
    <Button
      ref={button}
      type="button"
      title="Key N"
      aria-keyshortcuts="n"
      className="tabular-nums"
      onClick={() => onAdd(second)}
    >
      <Plus />
      Add at {formatDurationSeconds(second)}
    </Button>
  );
}

function DraftLine({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
}) {
  const { time, title } = draft;
  const isWrong = time.trim() !== "" && parseTime(time) === null;
  const field = "min-w-0 font-[550] outline-none!";
  return (
    <li>
      <div className="bg-background flex min-h-10.5 items-center gap-2.5 rounded-xl px-1.5 shadow-[inset_0_0_0_2px_var(--foreground)]">
        <input
          aria-label="Time"
          aria-invalid={isWrong}
          value={time}
          placeholder="0:00"
          autoFocus={time === ""}
          onChange={(event) =>
            onChange({ ...draft, time: event.currentTarget.value })
          }
          className={cn(
            field,
            "bg-track h-7 w-15 shrink-0 rounded-[7px] text-center text-[0.84375rem] font-semibold tabular-nums max-md:text-base",
          )}
        />
        <input
          aria-label="Name of the chapter"
          value={title}
          placeholder="What is it about?"
          maxLength={MAX_CHAPTER_TITLE}
          autoFocus={time !== ""}
          onChange={(event) =>
            onChange({ ...draft, title: event.currentTarget.value })
          }
          className={cn(
            field,
            "placeholder:text-muted-foreground h-10 flex-1 bg-transparent max-md:text-base",
          )}
        />
      </div>
      {isWrong && (
        <p role="alert" className="text-danger px-1.5 pt-1.5 text-[0.84375rem]">
          Write the time like 23:10.
        </p>
      )}
    </li>
  );
}

/** All of them at once, for a list from somewhere else. */
function ChapterList({
  text,
  hasSome,
  isSaving,
  onChange,
  onCancel,
  onSave,
}: {
  text: string;
  hasSome: boolean;
  isSaving: boolean;
  onChange: (text: string) => void;
  onCancel: () => void;
  onSave: (chapters: Chapter[]) => void;
}) {
  const { chapters, without } = parseChapters(text);
  const count = chapters.length;
  const isEmpty = !text.trim();
  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(chapters);
      }}
    >
      <Textarea
        autoFocus
        aria-label="Chapters"
        value={text}
        placeholder={"0:00 Introduction\n6:40 The first example"}
        onChange={(event) => onChange(event.currentTarget.value)}
        className="bg-background dark:bg-background max-h-80 min-h-50 shrink-0 leading-[1.75]"
      />
      <p role="status" className="text-muted-foreground mt-2.5 text-sm">
        {isEmpty
          ? "One per line, the time first. You can paste the whole description of a video."
          : chapterWords(count, without)}
      </p>
      <Footer>
        <Button
          type="button"
          variant="secondary"
          className="bg-track"
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button disabled={isSaving || (count === 0 && !(hasSome && isEmpty))}>
          {count === 0
            ? hasSome
              ? "Delete all"
              : "Add"
            : `${hasSome ? "Save" : "Add"} ${count} ${count === 1 ? "chapter" : "chapters"}`}
        </Button>
      </Footer>
    </form>
  );
}
