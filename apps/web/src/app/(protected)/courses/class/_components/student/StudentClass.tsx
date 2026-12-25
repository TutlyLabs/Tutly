"use client";

import Link from "next/link";
import { Bookmark, ExternalLink, MessageCircle } from "lucide-react";
import { toast } from "sonner";

import {
  ClassRow,
  type Outline,
  type OutlineClass,
} from "@/components/learn/ClassRow";
import { useHeading } from "@/components/shell/heading";
import { ROUND } from "@/components/shell/TopBar";
import type { SessionUser } from "@/lib/auth";
import { showsLiveBanner } from "@/lib/live-class";
import { embeddedVideo, recordingPage } from "@/lib/video-link";
import { dayName, fullDate, timeOfDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Parts } from "@tutly/ui/parts";
import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { cn } from "@tutly/utils";
import { classTitle, numberInTitle } from "@tutly/utils/titles";

import { ClassPanel } from "./ClassPanel";
import { ClassSkeleton } from "./ClassSkeleton";
import { Stage } from "./Stage";

export type ClassDetails = RouterOutputs["classes"]["getClassDetails"];

const AROUND = 3;

export default function StudentClass({
  user,
  courseId,
  classId,
}: {
  user: SessionUser;
  courseId: string;
  classId: string;
}) {
  const details = api.classes.getClassDetails.useQuery({ id: classId });
  const outline = api.studentCourse.outline.useQuery({ courseId });
  useHeading(
    outline.data?.course.title ?? "Courses",
    `/courses/detail?id=${courseId}`,
  );

  if (details.isError || outline.isError) {
    return (
      <LoadError
        onRetry={() => {
          void details.refetch();
          void outline.refetch();
        }}
      />
    );
  }
  if (!details.data || !outline.data) return <ClassSkeleton />;

  const current = details.data;
  const course = outline.data;
  const video = embeddedVideo(current.video.videoLink, current.video.videoType);
  const page = recordingPage(current.video, current.meetingUrl);
  // An upload counts from the moment it starts, so its progress shows here.
  const hasRecording =
    current.video.videoType === "HLS"
      ? !!current.video.hlsPlaylistUrl || current.video.status !== "READY"
      : !!video || !!page;
  const live = showsLiveBanner(current, hasRecording);
  const entry =
    course.classes.find((item) => item.id === classId) ??
    course.coming.find((item) => item.id === classId);

  return (
    <div className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] max-md:-mx-4 md:gap-4 lg:grid-cols-[minmax(0,1fr)_21.75rem]">
      <Stage
        user={user}
        details={current}
        course={course}
        video={video}
        page={page}
        live={live}
        hasRecording={hasRecording}
      />
      <ClassPanel
        user={user}
        details={current}
        outline={course}
        className="order-3 max-md:mx-4 lg:order-none"
      />
      <Title
        user={user}
        details={current}
        outline={course}
        entry={entry}
        videoUrl={live ? null : (video?.url ?? null)}
        className="order-2 max-md:mx-4 lg:order-none lg:col-span-2"
      />
      <div className="order-4 max-md:mx-4 lg:order-none lg:col-span-2 lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:gap-12">
        <div className="min-w-0">
          <Around outline={course} classId={classId} />
        </div>
        {course.chatId && <Ask outline={course} chatId={course.chatId} />}
      </div>
    </div>
  );
}

function Title({
  user,
  details,
  outline: { teacher, course },
  entry,
  videoUrl,
  className,
}: {
  user: SessionUser;
  details: ClassDetails;
  outline: Outline;
  entry: OutlineClass | undefined;
  videoUrl: string | null;
  className?: string;
}) {
  const date = entry?.date ?? details.createdAt;
  const coming = date > new Date();
  const isLive = details.classType === "LIVE";
  const attended = entry?.attended;
  return (
    <header
      className={cn(
        "mt-4 mb-4.5 gap-3 lg:mt-1.5 lg:mb-0 lg:flex lg:items-center",
        className,
      )}
    >
      <div className="min-w-0 max-lg:mb-3.5 lg:flex-1">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
          {classTitle(details.title)}
        </h1>
        <Parts className="text-muted-foreground mt-0.75">
          {entry?.number &&
            numberInTitle(details.title) === null &&
            `Class ${entry.number}`}
          {entry?.live
            ? "Live now"
            : coming
              ? `${fullDate(date)}, ${timeOfDay(date)}`
              : `${isLive ? "Live on" : "Recorded"} ${
                  /^\d/.test(dayName(date)) ? fullDate(date) : dayName(date)
                }`}
          {attended && (
            <Link
              href={`/statistics/detail?id=${course.id}`}
              className="underline-offset-4 hover:underline"
            >
              {attended.minutes
                ? `You stayed ${attended.minutes} min`
                : "You were there"}
            </Link>
          )}
          {attended === false && (
            <Link
              href={`/statistics/detail?id=${course.id}`}
              className="underline-offset-4 hover:underline"
            >
              Marked as absent
            </Link>
          )}
        </Parts>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:mr-2">
          <PersonAvatar accountId={teacher.id} src={teacher.image} size={40} />
          <p className="min-w-0 leading-[1.3]">
            <b className="block truncate text-[0.90625rem] font-semibold">
              {teacher.name}
            </b>
            <span className="text-muted-foreground block text-[0.8125rem]">
              Instructor
            </span>
          </p>
        </div>
        {videoUrl && (
          <a
            href={videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open the video in a new tab"
            className={ROUND}
          >
            <ExternalLink className="size-4.75" aria-hidden />
          </a>
        )}
        <BookmarkButton user={user} classId={details.id} courseId={course.id} />
      </div>
    </header>
  );
}

function BookmarkButton({
  user,
  classId,
  courseId,
}: {
  user: SessionUser;
  classId: string;
  courseId: string;
}) {
  const utils = api.useUtils();
  const key = { userId: user.id, objectId: classId };
  const { data } = api.bookmarks.getBookmark.useQuery(key);
  const toggle = api.bookmarks.toggleBookmark.useMutation({
    onSuccess: ({ bookmarked }) =>
      toast.success(bookmarked ? "Bookmark added" : "Bookmark removed"),
    onError: () => toast.error("Could not save the bookmark. Try again."),
    onSettled: () => utils.bookmarks.invalidate(),
  });
  const marked = toggle.isPending ? !data : !!data;
  return (
    <button
      type="button"
      aria-pressed={marked}
      aria-label="Bookmark"
      disabled={toggle.isPending}
      onClick={() =>
        toggle.mutate({
          objectId: classId,
          category: "CLASS",
          causedObjects: { classId, courseId },
        })
      }
      className={ROUND}
    >
      <Bookmark
        aria-hidden
        className={cn("size-4.75", marked && "fill-current")}
      />
    </button>
  );
}

/** The class after this one first, then the ones before it. */
function Around({ outline, classId }: { outline: Outline; classId: string }) {
  const { course, classes, coming } = outline;
  const index = classes.findIndex((item) => item.id === classId);
  const after = index > 0 ? classes[index - 1] : undefined;
  const before = classes.slice(index + 1, index + 1 + AROUND);
  const all = (
    <SectionAction asChild>
      <Link href={`/courses/detail?id=${course.id}`}>
        All {classes.length + coming.length} classes
      </Link>
    </SectionAction>
  );
  return (
    <>
      {after && (
        <Section title="Next class" aside={all}>
          <Rows>
            <ClassRow courseId={course.id} item={after} next />
          </Rows>
        </Section>
      )}
      {before.length > 0 && (
        <Section title="Earlier classes" aside={!after && all}>
          <Rows>
            {before.map((item) => (
              <ClassRow key={item.id} courseId={course.id} item={item} />
            ))}
          </Rows>
        </Section>
      )}
    </>
  );
}

function Ask({
  outline: { teacher, students },
  chatId,
}: {
  outline: Outline;
  chatId: string;
}) {
  const classmates = students - 1;
  return (
    <aside>
      <Panel title="Questions" className="mt-9">
        <p className="text-muted-foreground text-[0.90625rem] leading-[1.45]">
          Ask in the course chat. {teacher.name}
          {classmates > 0 &&
            ` and ${classmates} ${classmates === 1 ? "classmate" : "classmates"}`}{" "}
          can answer.
        </p>
        <Button asChild variant="secondary" className="mt-3.5 w-full">
          <Link href={`/community?g=${chatId}`}>
            <MessageCircle />
            Ask a question
          </Link>
        </Button>
      </Panel>
    </aside>
  );
}
