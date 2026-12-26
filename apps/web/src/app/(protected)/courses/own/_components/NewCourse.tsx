"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HardDrive, Layers, ListPlus, X } from "lucide-react";

import { Some } from "@/components/own-course/ClassRows";
import type { ClassDraft } from "@/components/own-course/SortableClasses";
import { SortableClasses } from "@/components/own-course/SortableClasses";
import { Tick } from "@/components/plan/Tick";
import { YouTubeLogo } from "@/components/player/YouTubeLogo";
import { useHeading } from "@/components/shell/heading";
import { createIdempotencyKeys } from "@/lib/idempotency-key";
import { ownCourseHref } from "@/lib/own-course/hrefs";
import {
  listAround,
  playlistUrl,
  readPaste,
  videoUrl,
} from "@/lib/own-course/paste";
import type { FoundVideo } from "@/lib/own-course/use-found-videos";
import { useFoundVideos } from "@/lib/own-course/use-found-videos";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { Section } from "@tutly/ui/section";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import { MakePanel } from "./MakePanel";
import { PlaylistReader } from "./PlaylistReader";

const MOST_CLASSES = 300;
/** YouTube's player tells about no more than these. */
const MOST_IN_PLAYLIST = 200;
const SHOWN = 12;
const USUAL_PER_WEEK = 3;

const PROBLEMS: Partial<Record<FoundVideo["access"], string>> = {
  PRIVATE: "Private, so it cannot be played here",
  MISSING: "Not there any more",
};

/** Whom most of the videos are from, if it is one channel. */
function channelOf(videos: readonly (FoundVideo | undefined)[]) {
  const names = new Set(videos.flatMap((video) => video?.madeBy ?? []));
  return names.size === 1 ? [...names][0]! : null;
}

type Read = { id: string; videos: string[] | null };

export default function NewCourse() {
  useHeading("New course", "/courses");
  const router = useRouter();
  const utils = api.useUtils();
  const [keys] = useState(createIdempotencyKeys);
  const [text, setText] = useState("");
  const [wantsOnlyVideo, setWantsOnlyVideo] = useState(false);
  /** `videos` is `null` when the playlist could not be read. */
  const [read, setRead] = useState<Read | null>(null);
  const [typedName, setTypedName] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set());
  const [perWeek, setPerWeek] = useState(USUAL_PER_WEEK);

  const paste = useMemo(() => readPaste(text), [text]);
  const around = wantsOnlyVideo ? null : listAround(text);
  const playlist = paste.playlist ?? around;
  const isRead = playlist !== null && read?.id === playlist;
  const links = useMemo(
    () =>
      playlist
        ? ((isRead && read.videos) || []).map(videoUrl)
        : paste.videos.slice(0, MOST_CLASSES),
    [playlist, isRead, read, paste.videos],
  );
  const listLink = playlist && playlistUrl(playlist);
  const found = useFoundVideos(listLink ? [listLink, ...links] : links);
  const list = listLink ? found.get(listLink) : undefined;

  const classes = links.map((link): ClassDraft & { isOn: boolean } => {
    const video = found.get(link);
    const problem = video
      ? PROBLEMS[video.access]
      : "Asking YouTube for the name";
    return {
      key: link,
      title: names[link] ?? video?.title ?? "",
      problem,
      isOn: !leftOut.has(link) && !(video && PROBLEMS[video.access]),
    };
  });
  const chosen = classes.filter(({ isOn }) => isOn);
  const name =
    typedName ??
    list?.title ??
    (links.length === 1 ? (found.get(links[0]!)?.title ?? "") : "");

  const make = api.ownCourses.create.useMutation({
    onSuccess: ({ id }) => {
      keys.done();
      void utils.ownCourses.list.invalidate();
      void utils.planner.courseWork.invalidate();
      router.replace(ownCourseHref(id));
    },
    onError: () => toast.failed("make the course"),
  });

  const isEmpty = playlist === null && links.length === 0;
  const missing =
    chosen.length === 0
      ? isEmpty
        ? null
        : "Choose at least one video"
      : name.trim()
        ? null
        : "It still needs a name";

  function save() {
    if (missing !== null || chosen.length === 0) return;
    const input = {
      title: name.trim().slice(0, 200),
      madeBy: list?.madeBy ?? channelOf(links.map((link) => found.get(link))),
      perWeek: perWeek || null,
      classes: chosen.map(({ key, title }, index) => ({
        link: key,
        title: title.trim() || `Class ${index + 1}`,
      })),
    };
    make.mutate({ ...input, idempotencyKey: keys.keyFor(input) });
  }
  const moveTo = (key: string, index: number) => {
    const others = links.filter((link) => link !== key);
    others.splice(index, 0, key);
    setText(others.join("\n"));
  };
  const clear = () => {
    setText("");
    setRead(null);
    setWantsOnlyVideo(false);
    setTypedName(null);
  };

  return (
    <form
      className={cn(
        "mx-auto grid grid-cols-[minmax(0,1fr)]",
        isEmpty
          ? "max-w-160 pt-[6vh]"
          : "max-w-[73.5rem] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="flex flex-col gap-6">
        <div>
          {isEmpty ? (
            <div className="mb-6">
              <h2 className="text-title">
                Paste a playlist, and it becomes a course
              </h2>
              <p className="text-muted-foreground mt-1 text-base">
                With classes, notes, and the place where you stopped.
              </p>
            </div>
          ) : (
            <p className="mb-2 font-semibold" aria-hidden>
              {playlist ? "Playlist or video" : "Videos, one link per line"}
            </p>
          )}
          {/* One field all the time, so that typing goes on. */}
          <Textarea
            autoFocus
            aria-label="Links to a playlist or to videos"
            value={text}
            rows={1}
            placeholder="A playlist or a video from YouTube"
            onChange={(event) => setText(event.target.value)}
            className={cn(
              "max-h-[40dvh] min-h-13 resize-none px-4 py-3.25",
              isEmpty && "min-h-14 text-base",
            )}
          />
          {paste.others.length > 0 && (
            <p className="text-muted-foreground text-small mt-1.5">
              {paste.others.length === 1
                ? `“${paste.others[0]!.slice(0, 60)}” is not a video from YouTube or Drive.`
                : `${paste.others.length} lines are not videos from YouTube or Drive.`}
            </p>
          )}
        </div>
        {isEmpty && <Ways />}
        {playlist && !isRead && (
          <PlaylistReader
            key={playlist}
            id={playlist}
            onRead={(videos) => setRead({ id: playlist, videos })}
            onFail={() => setRead({ id: playlist, videos: null })}
          />
        )}
        {playlist && isRead && (
          <Found
            title={list?.title ?? "The playlist"}
            madeBy={list?.madeBy ?? null}
            videos={read.videos}
            onlyVideo={
              around === null ? undefined : () => setWantsOnlyVideo(true)
            }
            onClear={clear}
          />
        )}
        {links.length > 0 && (
          <>
            <label className="block">
              <span className="mb-2 block font-semibold">Name</span>
              <Input
                value={name}
                maxLength={200}
                placeholder="What is it about?"
                onChange={(event) => setTypedName(event.target.value)}
              />
            </label>
            <Section
              title="Classes"
              className="mt-0"
              aside={
                <span className="text-muted-foreground text-small">
                  {chosen.length === classes.length
                    ? classes.length
                    : `${chosen.length} of ${classes.length}`}
                </span>
              }
            >
              {playlist ? (
                <Some items={classes} most={SHOWN}>
                  {(item) => (
                    <PickRow
                      key={item.key}
                      item={item}
                      onToggle={() =>
                        setLeftOut((before) => {
                          const next = new Set(before);
                          if (!next.delete(item.key)) next.add(item.key);
                          return next;
                        })
                      }
                    />
                  )}
                </Some>
              ) : (
                <SortableClasses
                  classes={classes}
                  onMove={moveTo}
                  onRename={(key, title) =>
                    setNames((before) => ({ ...before, [key]: title }))
                  }
                  onRemove={(key) =>
                    setText(links.filter((link) => link !== key).join("\n"))
                  }
                />
              )}
            </Section>
          </>
        )}
      </div>
      {!isEmpty && (
        <aside className="max-lg:mt-7">
          <MakePanel
            title={name}
            total={chosen.length}
            perWeek={perWeek}
            onPerWeek={setPerWeek}
            missing={missing}
            isBusy={make.isPending}
            action="Make the course"
            note="Only you see it. The lengths show once a class was played."
          />
        </aside>
      )}
    </form>
  );
}

const WAYS = [
  [Layers, "A whole playlist", "Every video becomes a class"],
  [ListPlus, "Single videos", "One link per line, in your order"],
  [HardDrive, "Your own files", "From Drive, if the link is open"],
] as const;

const Ways = () => (
  <ul className="grid gap-4">
    {WAYS.map(([Icon, title, text]) => (
      <li key={title} className="flex items-center gap-3.5">
        <Icon className="text-muted-foreground size-5 shrink-0" aria-hidden />
        <span className="flex-1 sm:flex sm:justify-between sm:gap-4">
          <b className="block font-semibold">{title}</b>
          <span className="text-muted-foreground text-small">{text}</span>
        </span>
      </li>
    ))}
  </ul>
);

/** The playlist, and a way back out of it. */
function Found({
  title,
  madeBy,
  videos,
  onlyVideo,
  onClear,
}: {
  title: string;
  madeBy: string | null;
  videos: string[] | null;
  onlyVideo?: () => void;
  onClear: () => void;
}) {
  return (
    <Panel className="flex items-start gap-3.5">
      <span className="bg-background dark:bg-raised grid size-11 shrink-0 place-items-center rounded-[27%]">
        <YouTubeLogo width={28} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-item">{videos ? title : "YouTube gave no answer"}</p>
        {videos ? (
          <Parts className="text-muted-foreground text-small">
            {[
              madeBy,
              videos.length < MOST_IN_PLAYLIST
                ? `${videos.length} videos`
                : `The first ${MOST_IN_PLAYLIST} videos`,
            ]}
          </Parts>
        ) : (
          <p className="text-muted-foreground text-small">
            The playlist may be private. You can paste its videos instead, one
            link per line.
          </p>
        )}
        {onlyVideo && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="mt-2.5"
            onClick={onlyVideo}
          >
            Only the one video
          </Button>
        )}
      </div>
      <button
        type="button"
        aria-label="Paste something else"
        onClick={onClear}
        className="text-muted-foreground hover:text-foreground relative cursor-pointer rounded-full after:absolute after:-inset-3"
      >
        <X className="size-4.5" aria-hidden />
      </button>
    </Panel>
  );
}

function PickRow({
  item: { title, problem, isOn },
  onToggle,
}: {
  item: ClassDraft & { isOn: boolean };
  onToggle: () => void;
}) {
  return (
    <li className="flex items-center gap-3 py-1.25 md:gap-3.5">
      <Tick isOn={isOn} label={title || "Video"} onChange={onToggle} />
      <div className="min-w-0 flex-1">
        {title && (
          <p
            className={cn(
              "text-item line-clamp-2",
              !isOn && "text-muted-foreground font-medium",
            )}
          >
            {title}
          </p>
        )}
        {problem && (
          <p className="text-muted-foreground text-small">{problem}</p>
        )}
      </div>
    </li>
  );
}
