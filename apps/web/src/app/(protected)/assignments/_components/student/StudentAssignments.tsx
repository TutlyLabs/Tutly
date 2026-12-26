"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronRight, Clock } from "lucide-react";

import { markWords } from "@/components/learn/ClassRow";
import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { WorkRow } from "@/components/learn/WorkRow";
import { StudentTests } from "@/components/timed-test/StudentTests";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { dayName } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import { TabRow } from "@tutly/ui/tab-row";

import { AssignmentsSkeleton } from "./AssignmentsSkeleton";

type Own = RouterOutputs["studentWork"]["list"];
export type OwnItem = Own["items"][number];
type Kind = OwnItem["status"]["kind"];
type Tab = "all" | Kind;

const HOME = "/assignments";
/** Of what is marked, before "All 10". */
const LATEST = 3;

const TITLES: Record<Kind, string> = {
  todo: "To do",
  waiting: "With your mentor",
  marked: "Marked",
};
const KINDS = Object.keys(TITLES) as Kind[];
const NOTHING: Record<Kind, string> = {
  todo: "Everything is handed in.",
  waiting: "Nothing waits for a mark.",
  marked: "Nothing is marked yet.",
};

export function DoneRow({
  item,
  course,
}: {
  item: OwnItem;
  /** Named only in a list with several courses. */
  course?: string;
}) {
  const { status, handedInAt, markedAt } = item;
  const isMarked = status.kind === "marked";
  const when = isMarked
    ? markedAt && `Marked ${dayName(markedAt)}`
    : handedInAt && `Handed in ${dayName(handedInAt)}`;
  return (
    <Row
      className="relative"
      lead={<RowMark>{isMarked ? <Check /> : <Clock />}</RowMark>}
      title={
        <Link
          href={`/assignments/detail?id=${item.id}`}
          className="underline-offset-4 after:absolute after:inset-0 hover:underline"
        >
          <span className="max-md:line-clamp-2 max-md:whitespace-normal">
            {item.title}
          </span>
        </Link>
      }
      facts={[
        course,
        item.classNumber && `Class ${item.classNumber}`,
        when,
      ].filter(Boolean)}
    >
      {isMarked && (
        <p className="text-muted-foreground text-small shrink-0">
          {status.maxScore ? (
            <>
              <b className="text-foreground text-lg font-[650] tracking-[-0.02em]">
                {status.score}
              </b>{" "}
              of {status.maxScore}
            </>
          ) : (
            markWords(status.score, null)
          )}
        </p>
      )}
      <ChevronRight
        aria-hidden
        className="text-muted-foreground size-4.5 shrink-0 max-md:hidden"
      />
    </Row>
  );
}

export function ToDoRow({
  item,
  course,
  primary,
}: {
  item: OwnItem;
  course: { id: string; title: string };
  primary?: boolean;
}) {
  return (
    <WorkRow {...item} course={course} showCourse={false} primary={primary} />
  );
}

export default function StudentAssignments() {
  const { data, isError, refetch } = api.studentWork.list.useQuery();
  const tests = api.papers.mine.useQuery({});
  if (!data)
    return isError ? (
      <LoadError
        onRetry={() => void refetch()}
        className="mx-auto max-w-[73.5rem]"
      />
    ) : (
      <AssignmentsSkeleton />
    );
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <PhoneTitle>Assignments</PhoneTitle>
      <StudentTests which="ahead" className="mt-0 mb-8" />
      {data.items.length > 0 ? (
        <Assignments own={data} />
      ) : tests.data?.length ? (
        <p className="text-muted-foreground">No assignment yet.</p>
      ) : (
        !tests.isPending && (
          <EmptyPage thing="memo" title="No assignment yet">
            The first one comes with your first class. You see it here and on
            your home page.
          </EmptyPage>
        )
      )}
      <StudentTests which="over" />
    </div>
  );
}

function Assignments({ own: { items, courses, average } }: { own: Own }) {
  const router = useRouter();
  const wanted = useSearchParams().get("tab");
  const ofKind = (kind: Kind) =>
    items.filter(({ status }) => status.kind === kind);
  const isMixed = courses.length > 1;

  const tabs = [
    { name: "all" as const, label: "All" },
    ...KINDS.map((name) => ({
      name,
      label: TITLES[name],
      count: ofKind(name).length,
    })),
  ];
  const tab: Tab =
    tabs.find(({ name }) => name === wanted)?.name ??
    (isMixed && ofKind("todo").length > 0 ? "todo" : "all");
  const open = (name: Tab) =>
    router.replace(`${HOME}?tab=${name}`, { scroll: false });

  const [first] = ofKind("todo");
  const rows = (list: OwnItem[], showsCourse: boolean) => (
    <Rows>
      {list.map((item) => {
        const course = courses.find(({ id }) => id === item.courseId)!;
        return item.status.kind === "todo" ? (
          <ToDoRow
            key={item.id}
            item={item}
            course={course}
            primary={item === first}
          />
        ) : (
          <DoneRow
            key={item.id}
            item={item}
            course={showsCourse ? course.title : undefined}
          />
        );
      })}
    </Rows>
  );

  const all = KINDS.map((kind) => {
    const list = ofKind(kind);
    if (list.length === 0) return null;
    const isLong = kind === "marked" && list.length > LATEST;
    return (
      <Section
        key={kind}
        title={TITLES[kind]}
        className="first:mt-7"
        aside={
          isLong && (
            <SectionAction onClick={() => open(kind)}>
              All {list.length}
            </SectionAction>
          )
        }
      >
        {rows(isLong ? list.slice(0, LATEST) : list, isMixed)}
      </Section>
    );
  });

  const one = (kind: Kind) => {
    const list = ofKind(kind);
    if (list.length === 0) {
      return kind === "todo" ? (
        <EmptyPage
          thing="party"
          title="Everything is handed in"
          className="mt-5 min-h-90"
          action={
            ofKind("marked").length > 0 && (
              <Button variant="secondary" onClick={() => open("marked")}>
                Look at your marks
              </Button>
            )
          }
        >
          New assignments show here as soon as a class brings one.
        </EmptyPage>
      ) : (
        <p className="text-muted-foreground py-6">{NOTHING[kind]}</p>
      );
    }
    if (!isMixed) return <div className="mt-3">{rows(list, false)}</div>;
    // The course with the first thing to do comes first.
    const order = [...new Set(list.map(({ courseId }) => courseId))];
    return order.map((id) => {
      const { title } = courses.find((course) => course.id === id)!;
      return (
        <section key={id} className="mt-9 first:mt-6">
          <h2 className="text-section mb-1 flex items-center gap-3">
            <SubjectLogo course={title} size={32} />
            {title}
          </h2>
          {rows(
            list.filter(({ courseId }) => courseId === id),
            false,
          )}
        </section>
      );
    });
  };

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div className="min-w-0">
        <TabRow<Tab>
          label="Assignments"
          tabs={tabs}
          value={tab}
          onChange={open}
        />
        <div>{tab === "all" ? all : one(tab)}</div>
      </div>
      <aside className="max-lg:mt-8">
        <YourProgress courses={courses} average={average} />
      </aside>
    </div>
  );
}

function YourProgress({
  courses,
  average,
}: {
  courses: Own["courses"];
  average: number | null;
}) {
  const sum = (key: "handedIn" | "work") =>
    courses.reduce((total, course) => total + course[key], 0);
  const mark = average !== null && [
    { name: "Average mark", value: <OutOf value={average} of={10} /> },
  ];
  return (
    <Panel title="Your progress">
      {courses.length > 1 ? (
        <Facts
          items={[
            ...courses.map(({ title, handedIn, work }) => ({
              name: title,
              value: <OutOf value={handedIn} of={work} />,
            })),
            ...(mark || []),
          ]}
        />
      ) : (
        <>
          <Progress
            value={sum("handedIn")}
            max={sum("work")}
            label="Assignments handed in"
            className="mt-3.5 mb-2"
          />
          <p className="text-muted-foreground">
            {sum("handedIn")} of {sum("work")} handed in
          </p>
          {mark && (
            <div className="border-line mt-3 border-t pt-2">
              <Facts items={mark} />
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
