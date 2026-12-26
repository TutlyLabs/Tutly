import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Download, Pencil } from "lucide-react";

import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { Progress } from "@tutly/ui/progress";
import { RowMark } from "@tutly/ui/row";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import type { CourseOutcomes, OutcomeRow } from "./count";
import { outcomesHref } from "../hrefs";
import { ReportSkeleton } from "../ReportSkeleton";
import { countOutcomes, levelWords, testsOf, withoutOutcome } from "./count";
import { FirstOutcomes } from "./FirstOutcomes";
import { RulesDialog } from "./RulesDialog";
import { ROUNDED, saveOutcomes } from "./save-outcomes";

const GRID =
  "grid items-center gap-x-4 grid-cols-[1.6fr_1fr] md:grid-cols-[minmax(0,1fr)_10.5rem_4rem_1rem]";

export function Outcomes({ courseId }: { courseId: string }) {
  const { data, isError, refetch } = api.outcomes.get.useQuery({ courseId });
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ReportSkeleton onlyBody />
    );
  }
  if (data.outcomes.length === 0) return <FirstOutcomes courseId={courseId} />;
  const { rows, average } = countOutcomes(data);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <div>
        <div role="table" aria-label="Outcomes">
          <div
            role="row"
            className={cn(
              GRID,
              "text-muted-foreground border-line border-b pb-2 text-[0.8125rem] max-md:sr-only",
            )}
          >
            {["Outcome", "Students who reached it", "Level"].map((name) => (
              <span key={name} role="columnheader">
                {name}
              </span>
            ))}
          </div>
          {rows.map((row) => (
            <OutcomeLine key={row.number} courseId={courseId} row={row} />
          ))}
        </div>
        {average !== null && (
          <p className={cn(GRID, "border-line border-t py-3")}>
            <span className="text-muted-foreground md:col-span-2">
              Average level
            </span>
            <b className="font-semibold whitespace-nowrap">
              {levelWords(average)}{" "}
              <span className="text-muted-foreground font-normal">of 3</span>
            </b>
          </p>
        )}
        <Button asChild variant="secondary" size="sm" className="mt-2">
          <Link href={outcomesHref(courseId, "edit")}>
            <Pencil />
            Edit the outcomes
          </Link>
        </Button>
      </div>
      <aside className="flex flex-col gap-4 max-lg:mt-7">
        {data.questions.length === 0 && (
          <Panel title="No test yet">
            <p className="text-muted-foreground">
              Outcomes are counted from the questions of tests, not from
              assignments.
            </p>
          </Panel>
        )}
        <Rules courseId={courseId} course={data} />
        <StillOpen courseId={courseId} course={data} />
      </aside>
    </div>
  );
}

function OutcomeLine({ courseId, row }: { courseId: string; row: OutcomeRow }) {
  const { number, text, questions, tests, percent, level } = row;
  const className = cn(
    GRID,
    "border-line gap-y-2.5 border-b py-3 last:border-b-0",
  );
  const cells = (
    <>
      <span
        role="cell"
        className="flex min-w-0 items-center gap-3.5 max-md:col-span-2"
      >
        <RowMark className="text-sm font-medium">{number}</RowMark>
        <span className="min-w-0">
          <span className="text-item block underline-offset-4 group-hover:underline">
            {text}
          </span>
          {questions.length > 0 ? (
            <Parts className="text-muted-foreground text-small">
              {plural(questions.length, "question")}
              {tests.length > 2 ? `${tests.length} tests` : tests.join(" and ")}
            </Parts>
          ) : (
            <span className="text-muted-foreground text-small block">
              No question yet
            </span>
          )}
        </span>
      </span>
      <Cell name="Students who reached it">
        {percent === null ? (
          <Nothing />
        ) : (
          <>
            <b className="mb-1.5 block text-[0.9375rem] leading-tight font-semibold">
              {percent}%
            </b>
            <Progress
              value={percent}
              max={100}
              label={`Outcome ${number}: students who reached it`}
            />
          </>
        )}
      </Cell>
      <Cell name="Level">
        {level === null ? (
          <Nothing />
        ) : (
          <b className="font-semibold">
            <OutOf value={level} of={3} />
          </b>
        )}
      </Cell>
      {questions.length > 0 && (
        <ChevronRight
          aria-hidden
          className="text-muted-foreground size-4.25 max-md:hidden"
        />
      )}
    </>
  );
  return questions.length > 0 ? (
    <Link
      role="row"
      href={outcomesHref(courseId, number)}
      className={cn("group", className)}
    >
      {cells}
    </Link>
  ) : (
    <div role="row" className={className}>
      {cells}
    </div>
  );
}

const Nothing = () => (
  <span className="text-muted-foreground">
    <span aria-hidden>–</span>
    <span className="sr-only">Not known yet</span>
  </span>
);

const Cell = ({
  name,
  children,
}: {
  name: string;
  children: React.ReactNode;
}) => (
  <span role="cell" className="min-w-0 max-md:self-start">
    <span
      aria-hidden
      className="text-muted-foreground block pb-0.5 text-[0.8125rem] md:hidden"
    >
      {name}
    </span>
    {children}
  </span>
);

function Rules({
  courseId,
  course: { rules, canChangeRules },
}: {
  courseId: string;
  course: CourseOutcomes;
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <Panel title="How it is counted">
      <p className="text-muted-foreground border-line border-b pb-3 text-[0.90625rem]">
        An answer counts from {rules.answer}% of its marks. An outcome is the
        average of its questions. {ROUNDED}
      </p>
      <div className="pt-1.5">
        <Facts
          items={rules.levels.map((from, index) => ({
            name: `Level ${index + 1}`,
            value: `from ${from}%`,
          }))}
        />
      </div>
      {canChangeRules && (
        <>
          <Button
            variant="secondary"
            className="mt-3 w-full"
            onClick={() => setOpen(true)}
          >
            Edit
          </Button>
          <RulesDialog
            courseId={courseId}
            rules={rules}
            open={isOpen}
            onClose={() => setOpen(false)}
          />
        </>
      )}
    </Panel>
  );
}

function StillOpen({
  courseId,
  course,
}: {
  courseId: string;
  course: CourseOutcomes;
}) {
  const open = withoutOutcome(course.questions);
  if (open.length === 0) return null;
  const tests = testsOf(open);
  return (
    <Panel title="Still open">
      <Link
        href={outcomesHref(courseId, "open")}
        className="group flex min-h-11 items-center gap-3"
      >
        <span className="min-w-0 flex-1">
          <b className="block text-[0.90625rem] font-semibold underline-offset-4 group-hover:underline">
            {plural(open.length, "question")} without an outcome
          </b>
          <span className="text-muted-foreground text-small block">
            {tests.length > 2 ? `${tests.length} tests` : tests.join(" and ")}
          </span>
        </span>
        <ChevronRight aria-hidden className="text-muted-foreground size-4.25" />
      </Link>
    </Panel>
  );
}

export function DownloadOutcomes({
  course: { id: courseId, title },
}: {
  course: { id: string; title: string };
}) {
  const { data } = api.outcomes.get.useQuery({ courseId });
  if (!data?.outcomes.length) return null;
  const save = async () => {
    try {
      await saveOutcomes(title, data);
    } catch (error) {
      toast.failed("make the file", error, save);
    }
  };
  return (
    <Button variant="secondary" size="sm" onClick={() => void save()}>
      <Download />
      Download
    </Button>
  );
}
