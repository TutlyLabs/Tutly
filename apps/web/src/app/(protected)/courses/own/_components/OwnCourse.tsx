"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { EllipsisVertical, Pencil, Play, Trash2 } from "lucide-react";

import { classHref } from "@/components/learn/ClassRow";
import { PanelLink } from "@/components/learn/PanelLink";
import type { OwnCoursePage } from "@/components/own-course/ClassRows";
import {
  NextClassRow,
  OwnClassRow,
  Some,
} from "@/components/own-course/ClassRows";
import { CourseHead } from "@/components/own-course/CourseHead";
import { ShareLink } from "@/components/share/ShareLink";
import { useHeading } from "@/components/shell/heading";
import { editCourseHref, sharedCoursePath } from "@/lib/own-course/hrefs";
import {
  dateWords,
  endOfCourse,
  lengthOf,
  lengthWords,
} from "@/lib/own-course/words";
import { useNow } from "@/lib/planner/use-now";
import { api } from "@/trpc/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Section } from "@tutly/ui/section";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";
import { dayKeyOf } from "@tutly/utils/engagement";

import { CourseSkeleton } from "../../_components/student/CourseSkeleton";

const NEXT_SHOWN = 6;
const FRESH_SHOWN = 8;
const DONE_SHOWN = 3;
/** When it is put back on the daily list. */
const USUAL_PER_WEEK = 3;

export default function OwnCourse() {
  useHeading("Courses", "/courses");
  const courseId = useSearchParams().get("id") ?? "";
  const { data, error, refetch } = api.ownCourses.get.useQuery(
    { courseId },
    { enabled: courseId !== "" },
  );
  if (data) return <Course course={data} />;
  if (courseId === "" || error?.data?.code === "NOT_FOUND")
    return (
      <EmptyPage
        thing="books"
        title="This course is not here"
        action={
          <Button asChild>
            <Link href="/courses">All courses</Link>
          </Button>
        }
      >
        It was deleted, or it belongs to somebody else.
      </EmptyPage>
    );
  return error ? (
    <LoadError onRetry={() => void refetch()} />
  ) : (
    <CourseSkeleton />
  );
}

function Course({ course }: { course: OwnCoursePage }) {
  const { id, title, madeBy, classes, nextClassId } = course;
  const done = classes.filter(({ doneAt }) => doneAt);
  const next = classes.find((item) => item.id === nextClassId);
  // What was left out before the next one comes after the rest.
  const open = classes.filter(
    (item) => !item.doneAt && item.id !== nextClassId,
  );
  const coming = [
    ...open.filter(({ number }) => number > (next?.number ?? 0)),
    ...open.filter(({ number }) => number < (next?.number ?? 0)),
  ];
  const isFresh = done.length === 0 && !next?.lastAt;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CourseHead
        title={title}
        facts={["Your own course", madeBy && `From ${madeBy}`]}
      >
        <ShareCourse course={course} />
        {next && (
          <Button
            asChild
            className="max-md:h-11.5 max-md:flex-1 max-[22.5rem]:[&_svg]:hidden"
          >
            <Link href={classHref(id, next.id)}>
              <Play className="fill-current" />
              {next.lastAt ? "Continue" : "Watch"} class {next.number}
            </Link>
          </Button>
        )}
        <MoreMenu course={course} />
      </CourseHead>
      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div className="max-lg:order-2">
          {isFresh ? (
            <Section title="Classes" className="mt-0 max-lg:mt-7">
              <Some items={classes} most={FRESH_SHOWN}>
                {(item) => (
                  <OwnClassRow key={item.id} courseId={id} item={item} />
                )}
              </Some>
            </Section>
          ) : (
            next && (
              <Section title="Next" className="mt-0 max-lg:mt-7">
                <Some items={[next, ...coming]} most={NEXT_SHOWN}>
                  {(item) =>
                    item === next ? (
                      <NextClassRow key={item.id} courseId={id} item={item} />
                    ) : (
                      <OwnClassRow key={item.id} courseId={id} item={item} />
                    )
                  }
                </Some>
              </Section>
            )
          )}
          {done.length > 0 && (
            <Section
              title="Done"
              className={next ? undefined : "mt-0 max-lg:mt-7"}
              aside={
                <span className="text-muted-foreground text-small">
                  {done.length}
                </span>
              }
            >
              <Some items={[...done].reverse()} most={DONE_SHOWN}>
                {(item) => (
                  <OwnClassRow key={item.id} courseId={id} item={item} />
                )}
              </Some>
            </Section>
          )}
        </div>
        <aside className="flex flex-col gap-4 max-lg:contents">
          <ProgressPanel course={course} done={done.length} />
          <Notes course={course} />
        </aside>
      </div>
    </div>
  );
}

function ProgressPanel({
  course,
  done,
}: {
  course: OwnCoursePage;
  done: number;
}) {
  const { id, title, classes, perWeek } = course;
  const today = dayKeyOf(useNow());
  const utils = api.useUtils();
  const change = api.ownCourses.change.useMutation({
    onMutate: ({ perWeek: next = null }) => {
      const key = { courseId: id };
      const before = utils.ownCourses.get.getData(key);
      utils.ownCourses.get.setData(
        key,
        (page) => page && { ...page, perWeek: next },
      );
      return before;
    },
    onError: (_error, _input, before) => {
      utils.ownCourses.get.setData({ courseId: id }, before);
      toast.failed("save that");
    },
    onSettled: () => {
      void utils.ownCourses.list.invalidate();
      void utils.planner.courseWork.invalidate();
    },
  });
  const open = classes.filter(({ doneAt }) => !doneAt);
  const left = lengthOf(open);
  const isOver = open.length === 0;
  const amount = left ? lengthWords(left) : `${open.length} classes`;
  return (
    <Panel>
      <p className="text-muted-foreground">
        <b className="text-foreground text-[1.375rem] font-[650] tracking-[-0.03em]">
          {done}
        </b>{" "}
        of {classes.length}
      </p>
      <Progress
        className="mt-2"
        value={done}
        max={classes.length}
        label={title}
      />
      {isOver ? (
        <h2 className="mt-4 font-semibold tracking-[-0.015em]">
          All classes are watched
        </h2>
      ) : (
        <>
          <h2 className="mt-4 font-semibold tracking-[-0.015em]">
            {perWeek
              ? `Done on ${dateWords(endOfCourse(open.length, perWeek, today))}`
              : "As it comes"}
          </h2>
          <p className="text-muted-foreground text-small mt-0.5">
            {perWeek
              ? `${amount} left, at ${perWeek} a week`
              : `${amount} left`}
          </p>
          <label className="border-line mt-3 flex cursor-pointer items-center justify-between border-t pt-3 font-medium">
            Show on Today
            <Switch
              checked={perWeek !== null}
              onCheckedChange={(isOn) =>
                change.mutate({
                  courseId: id,
                  perWeek: isOn ? USUAL_PER_WEEK : null,
                })
              }
            />
          </label>
        </>
      )}
    </Panel>
  );
}

function Notes({ course: { id, notes } }: { course: OwnCoursePage }) {
  if (notes.length === 0) return null;
  return (
    <Panel className="max-lg:order-3 max-lg:mt-7">
      <h2 className="text-base font-semibold tracking-[-0.015em]">
        <PanelLink href="/notes">Your notes</PanelLink>
      </h2>
      <ul className="divide-line mt-1 divide-y">
        {notes.map(({ classId, number, text }) => (
          <li key={classId} className="relative py-2.5 last:pb-0">
            <p className="text-small line-clamp-3">{text}</p>
            <Link
              href={classHref(id, classId)}
              className="text-muted-foreground text-[0.8125rem] after:absolute after:inset-0"
            >
              Class {number}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function ShareCourse({
  course: { id: courseId, title },
}: {
  course: OwnCoursePage;
}) {
  const share = api.ownCourses.share.useMutation({
    onError: () => toast.failed("make the link"),
  });
  const stop = api.ownCourses.stopSharing.useMutation({
    onSuccess: () => share.reset(),
  });
  return (
    <ShareLink
      title={title}
      message={`${title}, the course I watch`}
      heading="Share this course"
      path={share.data && sharedCoursePath(share.data.key)}
      isEnding={stop.isPending}
      onOpen={() => !share.data && share.mutate({ courseId })}
      onEnd={() => stop.mutateAsync({ courseId })}
    >
      Your friends get the same classes, at zero. They see your first name, and
      never your notes or how far you are.
    </ShareLink>
  );
}

function MoreMenu({ course: { id, title } }: { course: OwnCoursePage }) {
  const router = useRouter();
  const utils = api.useUtils();
  const [asks, setAsks] = useState(false);
  const remove = api.ownCourses.remove.useMutation({
    onSuccess: () => {
      router.push("/courses");
      toast.deleted(title);
      void utils.ownCourses.invalidate();
      void utils.planner.courseWork.invalidate();
    },
    onError: () => toast.failed("delete the course"),
  });
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            aria-label="More"
            className="max-md:size-11.5"
          >
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={editCourseHref(id)}>
              <Pencil />
              Edit
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setAsks(true)}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={asks} onOpenChange={setAsks}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {title}?</AlertDialogTitle>
            <AlertDialogDescription>
              Your notes and your place in its classes go with it. Friends who
              took a copy keep theirs.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={() => remove.mutate({ courseId: id })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
