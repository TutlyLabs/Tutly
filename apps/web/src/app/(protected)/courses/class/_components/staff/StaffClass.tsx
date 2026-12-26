"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  EllipsisVertical,
  ExternalLink,
  FolderInput,
  Pencil,
  Trash2,
} from "lucide-react";

import { Questions } from "@/components/learn/Questions";
import { Chapters, ChapterSheet } from "@/components/player/Chapters";
import { PlayerProvider, usePlayerState } from "@/components/player/context";
import { createPlayer } from "@/components/player/player-store";
import { useHeading } from "@/components/shell/heading";
import { ROUND } from "@/components/shell/TopBar";
import type { SessionUser } from "@/lib/auth";
import { showsLiveBanner } from "@/lib/live-class";
import { embeddedVideo, recordingPage } from "@/lib/video-link";
import { capital, dayName, fullDate, timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { formatDurationSeconds } from "@tutly/utils";
import { classTitle, numberInTitle } from "@tutly/utils/titles";
import { recogniseLink } from "@tutly/utils/video-link";

import { DeleteClassDialog } from "../../../_components/staff/DeleteClassDialog";
import type { CoursePage } from "../../../_components/staff/StaffCourse";
import type { StaffClass as ClassItem } from "../../../_components/staff/StaffWeeks";
import { BookmarkButton, useBookmark } from "../BookmarkButton";
import type { ClassDetails } from "../class-details";
import { ClassList } from "../ClassList";
import { PanelTabs, type PanelTab } from "../PanelTabs";
import { runsHere, Stage } from "../Stage";
import { ClassSkeleton } from "../student/ClassSkeleton";
import { ChapterEditor } from "./ChapterEditor";
import { problemOf, useLookedUp } from "./FoundVideo";
import { StaffWork, type Results } from "./StaffWork";

const ClassNotes = dynamic(() => import("../ClassNotes"), {
  loading: () => <p className="text-muted-foreground">Loading</p>,
});

/** One class for those who run the course, and for mentors with their group. */
export default function StaffClass({
  user,
  courseId,
  classId,
}: {
  user: SessionUser;
  courseId: string;
  classId: string;
}) {
  const [player] = useState(createPlayer);
  const [showsChapters, setShowsChapters] = useState(false);
  const details = api.classes.getClassDetails.useQuery({ id: classId });
  const course = api.staffCourses.page.useQuery({ courseId });
  const { data: results } = api.staffCourses.classResults.useQuery({ classId });
  useHeading(course.data?.title ?? "Courses", `/courses/detail?id=${courseId}`);

  const item = course.data?.classList.find(({ id }) => id === classId);
  const isElsewhere = course.data && !item && !course.isFetching;
  if (details.isError || course.isError || isElsewhere) {
    return (
      <LoadError
        onRetry={() => {
          void details.refetch();
          void course.refetch();
        }}
      />
    );
  }
  if (!details.data || !course.data || !item) return <ClassSkeleton />;

  const { video } = details.data;
  const { canManage, classList } = course.data;
  const page = recordingPage(video, details.data.meetingUrl);
  // An upload counts from the moment it starts, so its progress shows here.
  const hasRecording =
    video.videoType === "HLS"
      ? !!video.hlsPlaylistUrl || video.status !== "READY"
      : !!page || !!embeddedVideo(video.videoLink, video.videoType);
  const isReady = item.hasRecording;
  const editHref = `/courses/class/edit?id=${courseId}&classId=${classId}`;

  const chapters: PanelTab = {
    id: "chapters",
    label: "Chapters",
    keeps: true,
    content: <ChapterEditor classId={classId} video={video} />,
  };
  const tabs: PanelTab[] = [
    ...(canManage && isReady ? [chapters] : []),
    {
      id: "work",
      label: "Work",
      content: (
        <StaffWork
          course={course.data}
          item={item}
          details={details.data}
          results={results}
        />
      ),
    },
    {
      id: "notes",
      label: "Notes",
      keeps: true,
      content: (
        <ClassNotes
          user={user}
          classId={classId}
          courseId={courseId}
          knowsTime={video.can.resume}
        />
      ),
    },
    {
      id: "classes",
      label: "Classes",
      content: (
        <ClassList
          courseId={courseId}
          classId={classId}
          classes={[...classList].reverse()}
          factsOf={({ heldAt }) => capital(dayName(heldAt))}
          all={
            classList.length > 1
              ? `All ${classList.length} classes`
              : "All classes"
          }
        />
      ),
    },
  ];

  return (
    <PlayerProvider value={player}>
      <div className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] max-md:-mx-4 md:gap-4 lg:grid-cols-[minmax(0,1fr)_21.75rem]">
        <Stage
          details={details.data}
          courseId={courseId}
          username={user.username}
          teacherName="The instructor"
          editHref={canManage ? editHref : undefined}
          isStudent={false}
          page={page}
          live={showsLiveBanner(details.data, hasRecording)}
          hasRecording={hasRecording}
          end={{ title: "That was all of it" }}
          onChapters={() => setShowsChapters(true)}
        />
        <PanelTabs tabs={tabs} className="order-3 max-md:mx-4 lg:order-none" />
        <Header
          user={user}
          course={course.data}
          item={item}
          details={details.data}
          editHref={editHref}
        />
        <div className="order-4 max-md:mx-4 lg:order-none lg:col-span-2 lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem] lg:gap-12">
          <div className="min-w-0">
            {canManage && isReady && <OpenForAll link={video.videoLink} />}
            {!canManage && <Chapters video={video} />}
            <Questions
              classId={classId}
              user={user}
              knowsTime={video.can.resume}
              canJump={video.can.jumpToChapter}
              isStaff
              canManage={canManage}
              isLive={runsHere(details.data)}
            />
          </div>
          <aside>
            <Numbers
              courseId={courseId}
              item={item}
              details={details.data}
              results={results}
            />
          </aside>
        </div>
      </div>
      <ChapterSheet
        video={video}
        isOpen={showsChapters}
        onOpenChange={setShowsChapters}
      />
    </PlayerProvider>
  );
}

function Header({
  user,
  course: { id: courseId, canManage },
  item,
  details,
  editHref,
}: {
  user: SessionUser;
  course: CoursePage;
  item: ClassItem;
  details: ClassDetails;
  editHref: string;
}) {
  const { heldAt, isLive, number } = item;
  const day = dayName(heldAt);
  const isComing = heldAt > new Date();
  return (
    <header className="order-2 mt-4 mb-4.5 flex items-start gap-3 max-md:mx-4 lg:order-none lg:col-span-2 lg:mt-1.5 lg:mb-0 lg:items-center">
      <div className="min-w-0 flex-1">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
          {classTitle(details.title)}
        </h1>
        <Parts className="text-muted-foreground mt-0.75">
          {number !== null &&
            numberInTitle(details.title) === null &&
            `Class ${number}`}
          {isComing
            ? `${fullDate(heldAt)}, ${timeOfDay(heldAt)}`
            : `${isLive ? "Live on" : "Recorded"} ${
                /^\d/.test(day) ? fullDate(heldAt) : day
              }`}
        </Parts>
      </div>
      {canManage ? (
        <>
          <Button asChild variant="secondary">
            <Link href={editHref}>
              <Pencil />
              Edit
            </Link>
          </Button>
          <More user={user} courseId={courseId} item={item} details={details} />
        </>
      ) : (
        <BookmarkButton user={user} classId={item.id} courseId={courseId} />
      )}
    </header>
  );
}

function More({
  user,
  courseId,
  item,
  details,
}: {
  user: SessionUser;
  courseId: string;
  item: ClassItem;
  details: ClassDetails;
}) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const { isMarked, isPending, toggle } = useBookmark({
    user,
    classId: item.id,
    courseId,
  });
  const link = recogniseLink(details.video.videoLink);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="More" className={ROUND}>
          <EllipsisVertical className="size-4.75" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={isPending} onSelect={toggle}>
            <Bookmark className={isMarked ? "fill-current" : undefined} />
            {isMarked ? "Remove the bookmark" : "Bookmark"}
          </DropdownMenuItem>
          {link?.kind === "YOUTUBE" && (
            <DropdownMenuItem asChild>
              <a href={link.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
                Open on YouTube
              </a>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <Link href={`/courses/move?id=${courseId}&classId=${item.id}`}>
              <FolderInput />
              Move to another week
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setIsDeleting(true)}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteClassDialog
        item={isDeleting ? item : undefined}
        onDeleted={() => router.replace(`/courses/detail?id=${courseId}`)}
        onClose={() => setIsDeleting(false)}
      />
    </>
  );
}

/** Speaks up only when students cannot watch the recording. */
function OpenForAll({ link: written }: { link: string | null }) {
  const link = recogniseLink(written);
  const { data, isFetching, refetch } = useLookedUp(link);
  const problem = link && problemOf(link, data?.access);
  if (!problem) return null;
  return (
    <Panel
      role="status"
      className="mt-9 flex items-start gap-3.5 max-sm:flex-wrap"
    >
      <span className="bg-track rounded-box grid size-11 shrink-0 place-items-center [&_svg]:size-5">
        {problem.mark}
      </span>
      <div className="min-w-0 flex-1">
        <b className="font-semibold">{problem.title}</b>
        <p className="text-muted-foreground text-[0.90625rem]">
          {problem.text}
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        className="bg-track max-sm:w-full"
        disabled={isFetching}
        onClick={() => void refetch()}
      >
        {isFetching ? "Checking" : "Check again"}
      </Button>
    </Panel>
  );
}

const SOURCES = {
  HLS: "Upload",
  YOUTUBE: "YouTube",
  DRIVE: "Google Drive",
  ZOOM: "Zoom",
};

function Numbers({
  courseId,
  item,
  details: { video, attachments },
  results,
}: {
  courseId: string;
  item: ClassItem;
  details: ClassDetails;
  results: Results | undefined;
}) {
  const known = usePlayerState((state) => Math.round(state.lengthSec));
  const length = known || video.duration;
  const isComing = item.heldAt > new Date();
  const canManage = results?.canManage ?? false;
  const work = results?.work ?? [];
  const titleOf = (id: string) =>
    attachments.find((one) => one.id === id)?.title ?? "Handed in";
  const link = "underline-offset-4 hover:underline";

  const recording = item.hasRecording
    ? `${SOURCES[video.videoType]}${length ? `, ${formatDurationSeconds(length)}` : ""}`
    : video.videoType === "HLS" && video.status !== "READY"
      ? "Almost ready"
      : "Not there yet";
  const attendance = !results ? (
    "…"
  ) : results.present !== null ? (
    <Link href={`/tutor/attendance/class?id=${item.id}`} className={link}>
      <OutOf value={results.present} of={results.students} />
    </Link>
  ) : canManage ? (
    <Link
      href={`/tutor/attendance?courseId=${courseId}&classId=${item.id}`}
      className="underline underline-offset-4"
    >
      Add it
    </Link>
  ) : (
    "Not taken yet"
  );

  return (
    <Panel title="This class" className="mt-9">
      <Facts
        items={[
          {
            name: "Recording",
            value: isComing ? "After the class" : recording,
          },
          ...(isComing ? [] : [{ name: "Attendance", value: attendance }]),
          ...work.map(({ id, handedIn }) => ({
            name: work.length === 1 ? "Handed in" : titleOf(id),
            value: (
              <Link href={`/assignments/detail?id=${id}`} className={link}>
                <OutOf value={handedIn} of={results?.students ?? 0} />
              </Link>
            ),
          })),
        ]}
      />
    </Panel>
  );
}
