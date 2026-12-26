"use client";

import Link from "next/link";
import {
  CalendarDays,
  Check,
  ClipboardCheck,
  Pencil,
  Radio,
  Upload,
} from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { useCan } from "@/lib/permissions/client";
import { plural } from "@/lib/plural";
import { capital, dayName, fullDate, timeOfDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { formatMark } from "@tutly/utils/papers";

import { useTopics } from "../setup/ChooseQuestions";
import {
  ALL_QUESTIONS,
  editTestHref,
  resultsHref,
  roomHref,
} from "../setup/links";
import { moment } from "../words";
import { NewTest } from "./NewTest";
import { WorkTabs } from "./WorkTabs";

type Test = RouterOutputs["papers"]["list"][number];

const PAGE = "mx-auto max-w-[73.5rem]";

const MARKS = {
  draft: Pencil,
  planned: CalendarDays,
  open: Radio,
  closed: ClipboardCheck,
  released: Check,
};

/** Where a test stands, and the one thing to do with it. */
export function standing(
  test: Test,
  canEdit: boolean,
  now = new Date(),
): { when: string; note?: string; action?: string; href: string } {
  const { id, stage, opensAt, closesAt, writing, handedIn, unread, average } =
    test;
  switch (stage) {
    case "open":
      return {
        when: `Open until ${moment(closesAt!, now)}`,
        note:
          writing > 0
            ? `${plural(writing, "student")} ${writing === 1 ? "is" : "are"} writing`
            : handedIn > 0
              ? `${plural(handedIn, "student")} handed in`
              : "Nobody is writing yet",
        action: "Open the room",
        href: roomHref(id),
      };
    case "planned": {
      const isNear = ["today", "tomorrow"].includes(dayName(opensAt!, now));
      return {
        when: isNear ? capital(dayName(opensAt!, now)) : fullDate(opensAt!),
        note: timeOfDay(opensAt!),
        ...(canEdit
          ? { action: "Edit", href: editTestHref(id) }
          : { href: roomHref(id) }),
      };
    }
    case "draft":
      return {
        when: "Draft",
        action: canEdit ? "Edit" : undefined,
        href: editTestHref(id),
      };
    case "closed":
      return {
        when: "Closed",
        note:
          unread > 0
            ? `${plural(unread, "text")} to read`
            : "Everything is read",
        action: unread > 0 ? "Read" : "Results",
        href: resultsHref(id) + (unread > 0 ? "&tab=read" : ""),
      };
    case "released":
      return {
        when: "Marks released",
        note: average === null ? undefined : `Average ${formatMark(average)}`,
        action: "Results",
        href: resultsHref(id),
      };
  }
}

function TestRow({
  test,
  canEdit,
  hasCourses,
}: {
  test: Test;
  canEdit: boolean;
  /** Tests of several courses stand in the list. */
  hasCourses: boolean;
}) {
  const { stage, title, course, questions, marks } = test;
  const { when, note, action, href } = standing(test, canEdit);
  const Mark = MARKS[stage];
  return (
    <Row
      className="max-md:flex-wrap"
      lead={
        <RowMark>
          <Mark />
        </RowMark>
      }
      title={title}
      facts={[
        hasCourses && course.title,
        plural(questions, "question"),
        marks > 0 && `${formatMark(marks)} ${marks === 100 ? "mark" : "marks"}`,
        stage === "draft" && !test.closesAt && "No date yet",
      ].filter(Boolean)}
    >
      <div className="flex items-center justify-between gap-4.5 max-md:w-full max-md:pl-13">
        <p className="min-w-37.5 leading-[1.4] md:text-right">
          <b className="text-item block">{when}</b>
          {note && (
            <span className="text-muted-foreground text-small">{note}</span>
          )}
        </p>
        {action && (
          <Button asChild variant={stage === "open" ? "default" : "secondary"}>
            <Link href={href} aria-label={`${action}: ${title}`}>
              {action}
            </Link>
          </Button>
        )}
      </div>
    </Row>
  );
}

const Loading = () => (
  <div aria-hidden className="divide-line divide-y">
    {[0, 1, 2, 3].map((row) => (
      <div key={row} className="flex items-center gap-3.5 py-3.25">
        <Skeleton className="size-10 rounded-full" />
        <div className="grid flex-1 gap-1.5">
          <Skeleton className="h-4.5 w-52" />
          <Skeleton className="h-4 w-32" />
        </div>
        <Skeleton className="h-10 w-24 rounded-full" />
      </div>
    ))}
  </div>
);

/** Every test of the courses, what runs now first. */
export default function TestList() {
  useHeading("Assignments");
  const canEdit = useCan("assignment", "update");
  const { data, isError, refetch } = api.papers.list.useQuery({});
  const isEmpty = data?.length === 0;
  return (
    <div className={PAGE}>
      <PhoneTitle>Assignments</PhoneTitle>
      <div className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {canEdit ? (
          <TabsWithBank tests={data?.length} />
        ) : (
          <WorkTabs value="tests" tests={data?.length} />
        )}
        {canEdit && !isEmpty && <NewTest />}
      </div>
      {!data ? (
        isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <Loading />
        )
      ) : isEmpty ? (
        <EmptyPage
          thing="hourglass"
          title="No test yet"
          action={
            canEdit && (
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button asChild variant="secondary" className="bg-track">
                  <Link href={`${ALL_QUESTIONS}?add=import`}>
                    <Upload />
                    Bring in questions
                  </Link>
                </Button>
                <NewTest isMain />
              </div>
            )
          }
        >
          {canEdit
            ? "Take questions from an old document, choose a time, and everybody writes on their own clock."
            : "When a test is planned for your students, it stands here."}
        </EmptyPage>
      ) : (
        <Rows>
          {data.map((test) => (
            <TestRow
              key={test.id}
              test={test}
              canEdit={canEdit}
              hasCourses={new Set(data.map(({ course }) => course.id)).size > 1}
            />
          ))}
        </Rows>
      )}
    </div>
  );
}

const TabsWithBank = ({ tests }: { tests: number | undefined }) => (
  <WorkTabs value="tests" tests={tests} questions={useTopics()?.total} />
);
