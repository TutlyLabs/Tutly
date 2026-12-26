"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Pencil, Play } from "lucide-react";

import { FileChip } from "@/components/notes/FileChip";
import { VoiceChip } from "@/components/notes/VoiceChip";
import { Marked } from "@/components/saved/Marked";
import {
  placeHref,
  PlaceMark,
  placeWords,
  type SavedItem,
} from "@/components/saved/place";
import { clickedSecond } from "@/components/tiptap-node/video-time-node/video-time-node-extension";
import { noteFiles } from "@/lib/note-files";
import { excerpt, notePictures, noteText } from "@/lib/note-text";
import { plural } from "@/lib/plural";
import { onDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Parts } from "@tutly/ui/parts";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import { NoteTags } from "./NoteTags";

const ContentPreview = dynamic(() => import("@/components/ContentPreview"), {
  loading: () => <Skeleton className="h-24 rounded-xl" />,
});

/** Of each kind, then "+2". */
const SHOWN = 3;

/** The own text below the name makes it a note, the mark on the right shows the bookmark. */
export function SavedRow({
  item,
  asked,
  knownTags,
}: {
  item: SavedItem;
  /** What was searched for. */
  asked: string;
  knownTags: string[];
}) {
  const { note, place, answers, savedAt } = item;
  const [isOpen, setIsOpen] = useState(false);
  const title = placeWords(item);
  const href = placeHref(item);
  const facts = [
    ...(place ? [place.course.title] : []),
    ...(answers ? [plural(answers, "answer")] : []),
    note
      ? `Changed ${onDay(note.updatedAt)}`
      : savedAt && `Saved ${onDay(savedAt)}`,
  ];
  const name = (
    <span
      className={cn(
        "text-item block underline-offset-4 group-hover:underline",
        !isOpen && "truncate",
        !place && "text-muted-foreground",
      )}
    >
      <Marked text={title} asked={place ? asked : ""} />
    </span>
  );
  const head = (
    <>
      {name}
      <Parts className="text-muted-foreground text-small">{facts}</Parts>
    </>
  );
  return (
    <li className="relative flex gap-3 py-4 md:gap-3.5">
      <PlaceMark {...item} />
      <div className="min-w-0 flex-1">
        {note ? (
          <>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setIsOpen(!isOpen)}
              className={cn(
                "group block w-full cursor-pointer rounded-lg text-left",
                // The whole row opens it. Open, its text can be selected.
                !isOpen && "after:absolute after:inset-0",
              )}
            >
              {head}
            </button>
            {isOpen ? (
              <OpenNote
                item={item}
                note={note}
                href={href}
                knownTags={knownTags}
              />
            ) : (
              <Glimpse note={note} asked={asked} />
            )}
          </>
        ) : href ? (
          <Link
            href={href}
            className="group block rounded-lg after:absolute after:inset-0"
          >
            {head}
          </Link>
        ) : (
          head
        )}
      </div>
      <Mark item={item} title={title} />
    </li>
  );
}

type Note = NonNullable<SavedItem["note"]>;

function Glimpse({ note, asked }: { note: Note; asked: string }) {
  const text = noteText(note);
  const pictures = notePictures(note.descriptionJson);
  const files = noteFiles(note.descriptionJson);
  return (
    <>
      {text && (
        <p className="mt-2 line-clamp-2 max-w-[38.5rem] text-[0.9375rem] leading-[1.5]">
          <Marked text={excerpt(text, asked)} asked={asked} />
        </p>
      )}
      {pictures.length > 0 && (
        <p className="mt-2.5 flex flex-wrap items-center gap-2">
          {pictures.slice(0, SHOWN).map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt=""
              loading="lazy"
              className="bg-soft h-19 w-29 rounded-xl object-cover"
            />
          ))}
          <More of={pictures.length} />
        </p>
      )}
      {files.length > 0 && (
        // Above the row, which opens the note.
        <div className="relative z-10 mt-2.5 flex w-fit max-w-full flex-wrap items-center gap-2">
          {files
            .slice(0, SHOWN)
            .map((file) =>
              file.kind === "VOICE" ? (
                <VoiceChip key={file.fileId} file={file} />
              ) : (
                <FileChip key={file.fileId} file={file} asked={asked} />
              ),
            )}
          <More of={files.length} />
        </div>
      )}
    </>
  );
}

const More = ({ of: count }: { of: number }) =>
  count > SHOWN && (
    <span className="text-muted-foreground text-small font-semibold">
      +{count - SHOWN}
    </span>
  );

function OpenNote({
  item,
  note,
  href,
  knownTags,
}: {
  item: SavedItem;
  note: Note;
  href: string | null;
  knownTags: string[];
}) {
  const router = useRouter();
  const editHref = placeHref(item, "notes");
  return (
    <div className="mt-2">
      <div
        onClick={(event) => {
          const second = clickedSecond(event.target);
          if (second !== null && editHref)
            router.push(`${editHref}&at=${second}`);
        }}
        className="[&_img]:max-w-full [&_img]:rounded-xl sm:[&_img]:max-w-[28.75rem]"
      >
        <ContentPreview
          plain
          content={note.description ?? ""}
          jsonContent={note.descriptionJson}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <NoteTags
          objectId={item.objectId}
          tags={note.tags}
          knownTags={knownTags}
        />
        {href && (
          <div className="flex gap-2">
            {editHref && (
              <Button asChild variant="secondary" size="sm">
                <Link href={editHref}>
                  <Pencil />
                  Edit
                </Link>
              </Button>
            )}
            <Button asChild variant="secondary" size="sm">
              <Link href={href}>
                {item.category === "CLASS" && <Play className="fill-current" />}
                {item.category === "CLASS" ? "Open the class" : "Open it"}
              </Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A bookmark that was taken away leaves its row until the page is left. */
function Mark({ item, title }: { item: SavedItem; title: string }) {
  const { category, objectId, place, savedAt } = item;
  const utils = api.useUtils();
  const [isMarked, setIsMarked] = useState(savedAt !== null);
  const { mutate, isPending } = api.bookmarks.toggleBookmark.useMutation({
    onSuccess: ({ bookmarked }) => {
      setIsMarked(bookmarked);
      const stale = { refetchType: "none" } as const;
      void utils.saved.invalidate(undefined, stale);
      void utils.bookmarks.invalidate(undefined, stale);
    },
    onError: () => toast.failed("change the bookmark"),
  });
  return (
    <button
      type="button"
      aria-pressed={isMarked}
      aria-label={`Bookmark ${title}`}
      disabled={isPending}
      onClick={() =>
        mutate({
          category,
          objectId,
          causedObjects: place
            ? {
                courseId: place.course.id,
                ...(place.classId && { classId: place.classId }),
              }
            : {},
        })
      }
      className="hover:bg-soft relative -mr-2.5 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150"
    >
      <Bookmark
        aria-hidden
        className={cn(
          "size-5",
          isMarked ? "fill-current" : "text-muted-foreground",
        )}
      />
    </button>
  );
}
