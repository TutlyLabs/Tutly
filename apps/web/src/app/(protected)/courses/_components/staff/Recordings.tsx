"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";

import { ClassMark } from "@/components/learn/ClassMark";
import { useHeading } from "@/components/shell/heading";
import { inLanes } from "@/lib/in-lanes";
import { capital, dayName } from "@/lib/when";
import { plural } from "@/lib/plural";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { classTitle } from "@tutly/utils/titles";

import { CourseSkeleton } from "../student/CourseSkeleton";
import type { CoursePage } from "./StaffCourse";

type Access = RouterOutputs["classPage"]["lookUpLink"]["access"];
type Recording = RouterOutputs["staffCourses"]["recordings"][number];

interface Found {
  access: Access;
  /** Such a row stays, so that it can say "Open now". */
  wasClosed: boolean;
}

const isClosed = (access: Access) =>
  access === "PRIVATE" || access === "MISSING";

const LANES = 5;
const TEN_MINUTES = 10 * 60_000;
const PLACES = { DRIVE: "Google Drive", YOUTUBE: "YouTube" };

/** Finds the recordings that students cannot watch. */
export function Recordings({ courseId }: { courseId: string }) {
  useHeading("Recordings", `/courses/detail?id=${courseId}`);
  const course = api.staffCourses.page.useQuery({ courseId });
  const list = api.staffCourses.recordings.useQuery(
    { courseId },
    { refetchOnWindowFocus: false },
  );
  if (course.isError || list.isError) {
    return (
      <LoadError
        onRetry={() => {
          void course.refetch();
          void list.refetch();
        }}
      />
    );
  }
  if (!course.data || !list.data) return <CourseSkeleton />;
  if (list.data.length === 0) {
    return (
      <EmptyState thing="calendar" title="Nothing to check">
        No recording of this course is on Drive or YouTube.
      </EmptyState>
    );
  }
  return <Checked course={course.data} recordings={list.data} />;
}

function useAccess(recordings: Recording[]) {
  const utils = api.useUtils();
  const [found, setFound] = useState<Record<string, Found>>({});
  const isGone = useRef(false);

  const check = useCallback(
    (links: string[], staleTime: number) =>
      inLanes(
        [...new Set(links)],
        LANES,
        async (link) => {
          const access = await utils.classPage.lookUpLink
            .fetch({ link }, { staleTime })
            .then((answer) => answer.access)
            .catch(() => "UNKNOWN" as const);
          if (isGone.current) return;
          setFound((now) => ({
            ...now,
            [link]: {
              access,
              wasClosed: isClosed(access) || !!now[link]?.wasClosed,
            },
          }));
        },
        () => isGone.current,
      ),
    [utils],
  );

  useEffect(() => {
    isGone.current = false;
    void check(
      recordings.map(({ link }) => link),
      TEN_MINUTES,
    );
    return () => {
      isGone.current = true;
    };
  }, [check, recordings]);

  return { found, check };
}

function Checked({
  course: { id: courseId, classList },
  recordings,
}: {
  course: CoursePage;
  recordings: Recording[];
}) {
  const { found, check } = useAccess(recordings);
  const opened = useRef(new Set<string>());

  // Back from Drive: only what was opened there can have changed.
  useEffect(() => {
    const onReturn = () => {
      if (document.hidden || opened.current.size === 0) return;
      const links = [...opened.current];
      opened.current.clear();
      void check(links, 0);
    };
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [check]);

  const accessOf = ({ link }: Recording) => found[link]?.access;
  const count = (access: Access) =>
    recordings.filter((one) => accessOf(one) === access).length;
  const total = recordings.length;
  const done = recordings.filter((one) => accessOf(one)).length;
  const closed = recordings.filter(({ link }) => found[link]?.wasClosed);
  const [isPrivate, isMissing, isUnknown] = [
    count("PRIVATE"),
    count("MISSING"),
    count("UNKNOWN"),
  ];
  const isDone = done === total;

  return (
    <div className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <div>
        {closed.length > 0 ? (
          <Section title="Not everybody can open these" className="mt-0">
            <Rows>
              {closed.map((one) => (
                <ClosedRow
                  key={one.classId}
                  courseId={courseId}
                  item={classList.find(({ id }) => id === one.classId)}
                  recording={one}
                  access={accessOf(one)}
                  onOpen={() => opened.current.add(one.link)}
                />
              ))}
            </Rows>
          </Section>
        ) : (
          isDone && (
            <EmptyState
              thing={isUnknown === total ? "hourglass" : "party"}
              title={
                isUnknown === total
                  ? "Nobody answered"
                  : "Students can open all of them"
              }
            >
              {isUnknown === total
                ? "Drive and YouTube gave no answer. Try it again later."
                : "Every recording that could be checked is open."}
            </EmptyState>
          )
        )}
        {!isDone && closed.length === 0 && (
          <p className="text-muted-foreground">
            Nothing found so far. This can take a minute.
          </p>
        )}
      </div>
      <aside className="flex flex-col gap-4 max-lg:mt-7">
        <Panel title={isDone ? plural(total, "recording") : "Checking"}>
          {!isDone && (
            <div role="status">
              <Progress value={done} max={total} label="Recordings checked" />
              <p className="text-muted-foreground mt-2 mb-1 text-[0.90625rem]">
                {done} of {total}
              </p>
            </div>
          )}
          <Facts
            items={[
              { name: "Open for everybody", value: count("OPEN") },
              ...(isPrivate > 0 || !isDone
                ? [{ name: "Not shared", value: isPrivate }]
                : []),
              ...(isMissing > 0
                ? [{ name: "Not there any more", value: isMissing }]
                : []),
              ...(isUnknown > 0
                ? [{ name: "No answer", value: isUnknown }]
                : []),
            ]}
          />
          {isDone && isPrivate + isMissing + isUnknown > 0 && (
            <Button
              variant="secondary"
              className="bg-track mt-3 w-full"
              onClick={() =>
                void check(
                  recordings
                    .filter((one) => accessOf(one) !== "OPEN")
                    .map(({ link }) => link),
                  0,
                )
              }
            >
              Check again
            </Button>
          )}
        </Panel>
        {isPrivate > 0 && (
          <Panel title="All at once">
            <p className="text-muted-foreground text-[0.90625rem]">
              Put the videos into one folder in Drive and share the folder:
              Share, then “Anyone with the link”. It counts for every file in
              it, and the links stay the same.
            </p>
          </Panel>
        )}
      </aside>
    </div>
  );
}

function ClosedRow({
  courseId,
  item,
  recording: { classId, link, place },
  access,
  onOpen,
}: {
  courseId: string;
  item: CoursePage["classList"][number] | undefined;
  recording: Recording;
  access: Access | undefined;
  onOpen: () => void;
}) {
  if (!item) return null;
  const title = classTitle(item.title);
  return (
    <Row
      lead={<ClassMark number={item.number} />}
      title={
        <Link
          href={`/courses/class?id=${courseId}&classId=${classId}`}
          className="underline-offset-4 hover:underline"
        >
          {title}
        </Link>
      }
      facts={[
        capital(dayName(item.heldAt)),
        access === "MISSING" ? "The file is not there any more" : PLACES[place],
      ]}
    >
      {access === "OPEN" ? (
        <span
          role="status"
          className="text-muted-foreground flex items-center gap-1.5 text-[0.90625rem]"
        >
          <Check className="size-4.25" aria-hidden />
          Open now
        </span>
      ) : access === "MISSING" ? (
        <Button asChild variant="secondary" size="sm">
          <Link
            href={`/courses/class/edit?id=${courseId}&classId=${classId}`}
            aria-label={`Add the recording of ${title} again`}
          >
            Add again
          </Link>
        </Button>
      ) : (
        <Button asChild variant="secondary" size="sm">
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onOpen}
            aria-label={`Open ${title} on ${PLACES[place]}`}
          >
            {place === "DRIVE" ? "Open in Drive" : "Open on YouTube"}
          </a>
        </Button>
      )}
    </Row>
  );
}
