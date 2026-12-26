import Link from "next/link";
import { Check, CircleDashed } from "lucide-react";

import { capital, dayName, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Parts } from "@tutly/ui/parts";
import { cn } from "@tutly/utils";

/** What one person can give. */
export const MOST = 10;

export type HandIn = RouterOutputs["marking"]["list"]["items"][number];

export const markingHref = (assignmentId: string, submissionId?: string) =>
  `/assignments/evaluate?id=${assignmentId}${
    submissionId ? `&submissionId=${submissionId}` : ""
  }`;

export const workWords = ({
  courseTitle,
  classNumber,
}: {
  courseTitle: string;
  classNumber: number | null;
}) => [courseTitle, classNumber && `Class ${classNumber}`].filter(Boolean);

export function TestCount({
  tests,
  className,
}: {
  tests: { passed: number; total: number } | null;
  className?: string;
}) {
  if (!tests) return null;
  const allPass = tests.passed === tests.total;
  const Icon = allPass ? Check : CircleDashed;
  return (
    <span
      className={cn(
        "text-muted-foreground text-small flex shrink-0 items-center gap-1.75",
        className,
      )}
    >
      <Icon aria-hidden className={cn("size-4", allPass && "text-success")} />
      {tests.passed} of {tests.total} tests
    </span>
  );
}

export function HandInRow({
  item: { id, person, work, handedInAt, tests, own, isByTests },
  showsWork,
}: {
  item: HandIn;
  /** Names the assignment, in a list with several. */
  showsWork?: boolean;
}) {
  const isDone = own !== null || isByTests;
  return (
    <li data-slot="row" className="flex items-center gap-3 py-3.25 md:gap-3.5">
      <PersonAvatar accountId={person.id} src={person.image} size={42} />
      <div className="min-w-0 flex-1">
        <p className="text-item truncate">{person.name}</p>
        <Parts className="text-muted-foreground text-small">
          {showsWork && work.title}
          {showsWork
            ? capital(dayName(handedInAt))
            : `Handed in ${dayName(handedInAt)}, ${timeOfDay(handedInAt)}`}
        </Parts>
        <TestCount tests={tests} className="mt-0.5 md:hidden" />
      </div>
      <TestCount tests={tests} className="max-md:hidden" />
      {own !== null && (
        <p className="text-muted-foreground text-small shrink-0 md:w-16 md:text-right">
          <b className="text-foreground text-[0.9375rem] font-semibold">
            {own}
          </b>{" "}
          {own <= MOST && `of ${MOST}`}
        </p>
      )}
      <Button asChild variant="secondary" size="sm" className="md:ml-3">
        <Link
          href={markingHref(work.id, id)}
          aria-label={`${isDone ? "Open" : "Mark"} ${work.title} of ${person.name}`}
        >
          {isDone ? "Open" : "Mark"}
        </Link>
      </Button>
    </li>
  );
}
