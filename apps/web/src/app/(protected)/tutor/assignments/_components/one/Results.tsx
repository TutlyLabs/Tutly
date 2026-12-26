"use client";

import { useState } from "react";
import Link from "next/link";
import { ListChecks, Lock } from "lucide-react";

import {
  HandInRow,
  markingHref,
} from "@/app/(protected)/assignments/_components/marking/HandInRow";
import { ShareBar } from "@/components/teach/ShareBar";
import { plural } from "@/lib/plural";
import { capital } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";

import { MissingPeople } from "./MissingPeople";
import type { StaffWorkPage } from "./StaffAssignment";
import { WhyDialog } from "./WhyDialog";

type Test = StaffWorkPage["tests"][number];

const FIRST = 5;
/** A test keeps its whole name. On a phone the bar stands below it. */
export const TEST_ROW =
  "flex-wrap md:flex-nowrap max-md:*:nth-2:basis-[calc(100%-3.25rem)] [&_.text-item]:whitespace-normal";

export function Results({ work }: { work: StaffWorkPage }) {
  const { students, handedIn, tests, toMark } = work;
  const [all, setAll] = useState(false);
  const run = tests.filter(({ total }) => total > 0);
  if (students === 0)
    return (
      <EmptyState thing="hourglass" title="No students yet">
        Results show here as soon as there are students in this course.
      </EmptyState>
    );
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div className="min-w-0 *:first:mt-0">
        {run.length > 0 ? (
          <Section
            title="Tests"
            aside={
              run.length > FIRST && (
                <SectionAction onClick={() => setAll(!all)}>
                  {all ? "Show fewer" : `All ${run.length}`}
                </SectionAction>
              )
            }
          >
            <Rows>
              {run.slice(0, all ? undefined : FIRST).map((test) => (
                <TestRow key={test.id} workId={work.id} test={test} />
              ))}
            </Rows>
          </Section>
        ) : (
          toMark > 0 && <ToMark work={work} />
        )}
        <MissingPeople
          key={work.id}
          workId={work.id}
          courseId={work.course.id}
          count={students - handedIn}
        />
      </div>
      <aside className="max-lg:mt-8">
        <Numbers work={work} />
      </aside>
    </div>
  );
}

function TestRow({ workId, test }: { workId: string; test: Test }) {
  const { name, isHidden, passed, total } = test;
  const [isOpen, setOpen] = useState(false);
  const failing = total - passed;
  return (
    <Row
      className={TEST_ROW}
      lead={<RowMark>{isHidden ? <Lock /> : <ListChecks />}</RowMark>}
      title={capital(name)}
      facts={[
        failing === 0
          ? "Everybody passes"
          : `${failing} ${failing === 1 ? "does" : "do"} not pass`,
        isHidden && "Hidden from students",
      ].filter(Boolean)}
    >
      <ShareBar
        value={passed}
        max={total}
        label={`Pass ${name}`}
        className="max-md:ml-13 max-md:flex-1 md:w-37.5"
      />
      {failing > 0 ? (
        <Button
          variant="secondary"
          size="sm"
          aria-haspopup="dialog"
          aria-label={`See why ${name} fails`}
          onClick={() => setOpen(true)}
        >
          See why
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          disabled
          aria-hidden
          className="invisible max-md:hidden"
        >
          See why
        </Button>
      )}
      {isOpen && (
        <WhyDialog workId={workId} test={test} onClose={() => setOpen(false)} />
      )}
    </Row>
  );
}

function ToMark({ work: { id, toMark } }: { work: StaffWorkPage }) {
  const { data } = api.marking.list.useQuery({
    tab: "toMark",
    assignmentId: id,
    limit: FIRST,
  });
  if (!data || data.items.length === 0) return null;
  return (
    <Section
      title="To mark"
      aside={
        <SectionAction asChild>
          <Link href={markingHref(id)}>All {toMark}</Link>
        </SectionAction>
      }
    >
      <Rows>
        {data.items.map((item) => (
          <HandInRow key={item.id} item={item} />
        ))}
      </Rows>
    </Section>
  );
}

function Numbers({ work }: { work: StaffWorkPage }) {
  const {
    id,
    students,
    handedIn,
    tested,
    allPassed,
    broken,
    average,
    toMark,
    withoutMark,
  } = work;
  const older = withoutMark - toMark;
  const facts = [
    ...(tested > 0
      ? [
          {
            name: "All tests passed",
            value: `${Math.round((allPassed / tested) * 100)}%`,
          },
        ]
      : []),
    ...(broken > 0 ? [{ name: "Code does not start", value: broken }] : []),
    ...(average !== null
      ? [{ name: "Average mark", value: <OutOf value={average} of={10} /> }]
      : []),
    ...(toMark > 0 ? [{ name: "To mark", value: toMark }] : []),
    ...(older > 0 ? [{ name: "Older, without a mark", value: older }] : []),
  ];
  return (
    <Panel title="Results">
      <Progress value={handedIn} max={students} label="Handed in" />
      <p className="text-muted-foreground mt-2.5 text-[0.90625rem]">
        {handedIn} of {plural(students, "student")} handed in
      </p>
      {facts.length > 0 && (
        <div className="border-line mt-3.5 border-t pt-2">
          <Facts items={facts} />
        </div>
      )}
      {handedIn > 0 && (
        <Button
          asChild
          variant={toMark > 0 ? "default" : "secondary"}
          className="mt-3.5 w-full"
        >
          <Link href={markingHref(id)}>
            {toMark > 0 ? `Mark ${toMark}` : "Look at the work"}
          </Link>
        </Button>
      )}
    </Panel>
  );
}
