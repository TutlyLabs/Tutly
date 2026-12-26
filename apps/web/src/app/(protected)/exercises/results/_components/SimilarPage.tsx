import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { CODE_TEXT } from "@/components/exercise/boxes";
import { PhoneTabs } from "@/components/exercise/PhoneTabs";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";
import { LANGUAGES } from "@tutly/utils/code-run";
import { similarLines } from "@tutly/utils/similar-code";

import { resultsHref } from "../_lib/results";
import { ResultsSkeleton } from "./ResultsSkeleton";

type SimilarGroup = RouterOutputs["exercises"]["similar"][number];

/** Where somebody of an older batch was. */
const withBatch = ({ name, batch }: SimilarGroup["students"][number]) =>
  batch ? `${name}, ${batch}` : name;

function likeness({ share, sameNames, students }: SimilarGroup) {
  const isWhole = share > 0.995;
  const those = students.length === 2 ? "Both" : "The two most alike";
  if (isWhole && sameNames) return `${those} are the same, word for word.`;
  if (isWhole)
    return `${those} are the same, except for the names in the code.`;
  return `${those} are ${share > 0.75 ? "mostly" : "partly"} the same, with ${sameNames ? "the same" : "other"} names in the code.`;
}

export default function SimilarPage({ id }: { id: string }) {
  useHeading("Similar solutions", resultsHref(id));
  const [at, setAt] = useState(0);
  const {
    data: groups,
    isError,
    refetch,
  } = api.exercises.similar.useQuery({ id }, { staleTime: 5 * 60_000 });
  if (!groups)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ResultsSkeleton />
    );
  const group = groups[Math.min(at, groups.length - 1)];
  if (!group)
    return (
      <EmptyState thing="memo" title="No solutions are alike">
        Short programs are left out, because there are few ways to write them.
      </EmptyState>
    );
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <header className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="text-title">
            {group.students.length} students with similar code
          </h1>
          <p className="text-muted-foreground">
            {likeness(group)} Look yourself: what was shown in class is often
            alike as well.
          </p>
        </div>
        {groups.length > 1 && (
          <nav aria-label="Groups" className="flex items-center gap-1.5">
            <span className="text-muted-foreground text-small mr-1.5">
              Group {at + 1} of {groups.length}
            </span>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Group before"
              disabled={at === 0}
              onClick={() => setAt(at - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Next group"
              disabled={at === groups.length - 1}
              onClick={() => setAt(at + 1)}
            >
              <ChevronRight />
            </Button>
          </nav>
        )}
      </header>
      <SideBySide key={at} group={group} />
    </div>
  );
}

function SideBySide({ group }: { group: SimilarGroup }) {
  const { students, language } = group;
  const [chosen, setChosen] = useState<[string, string]>([
    students[0]!.attemptId,
    students[1]!.attemptId,
  ]);
  const [left, right] = [
    api.exercises.attempt.useQuery({ attemptId: chosen[0] }),
    api.exercises.attempt.useQuery({ attemptId: chosen[1] }),
  ];
  /** The one that a phone shows. */
  const [side, setSide] = useState<"0" | "1">("0");
  const codes = [left.data?.code, right.data?.code];
  const [first, second] = codes;
  const alike = useMemo(
    () =>
      first === undefined || second === undefined
        ? null
        : similarLines(language, first, second),
    [first, second, language],
  );
  if (left.isError || right.isError)
    return (
      <LoadError
        onRetry={() => {
          void left.refetch();
          void right.refetch();
        }}
      />
    );
  return (
    <>
      <PhoneTabs<"0" | "1">
        label="Whose code"
        value={side}
        onChange={setSide}
        tabs={chosen.map((attemptId, at) => ({
          name: at ? "1" : "0",
          label: students.find((one) => one.attemptId === attemptId)!.name,
        }))}
        className="bg-background sticky top-0 z-10 -mx-1 mb-1 px-1 py-2 md:hidden"
      />
      {/* On a phone both lie on each other, so the other one opens at the same line. */}
      <div className="grid items-start gap-x-4 md:grid-cols-2">
        {chosen.map((attemptId, at) => {
          const student = students.find((one) => one.attemptId === attemptId)!;
          const code = codes[at];
          return (
            <section
              key={at}
              aria-label={student.name}
              className={cn(
                "min-w-0 max-md:col-start-1 max-md:row-start-1",
                String(at) !== side && "max-md:invisible",
              )}
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                {students.length > 2 ? (
                  <Select
                    value={attemptId}
                    onValueChange={(next) =>
                      setChosen(at ? [chosen[0], next] : [next, chosen[1]])
                    }
                  >
                    <SelectTrigger
                      aria-label={at ? "Second student" : "First student"}
                      className="w-60 min-w-0"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {students
                        .filter((one) => one.attemptId !== chosen[1 - at])
                        .map((one) => (
                          <SelectItem key={one.attemptId} value={one.attemptId}>
                            {withBatch(one)}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <>
                    <h2 className="text-section truncate max-md:hidden">
                      {withBatch(student)}
                    </h2>
                    {/* The switch above has the name already. */}
                    <p className="text-muted-foreground text-small truncate md:hidden">
                      {student.batch}
                    </p>
                  </>
                )}
                <Link
                  href={resultsHref(student.exerciseId, {
                    student: student.username,
                  })}
                  className="text-muted-foreground hover:text-foreground text-small ml-auto shrink-0 font-medium"
                >
                  All hand-ins
                </Link>
              </div>
              {code === undefined ? (
                <Skeleton className="h-96 rounded-2xl" />
              ) : (
                <Lines code={code} marked={alike?.[at]} />
              )}
            </section>
          );
        })}
      </div>
      <p className="text-muted-foreground text-small mt-3">
        Both in {LANGUAGES[language].name}, the hand-in that counts. Grey lines
        do the same, whatever the names are.
      </p>
    </>
  );
}

function Lines({ code, marked }: { code: string; marked?: Set<number> }) {
  return (
    <pre
      className={cn(
        CODE_TEXT,
        "bg-panel overflow-x-auto rounded-2xl py-3 text-[0.8125rem]",
      )}
    >
      {code
        .trimEnd()
        .split("\n")
        .map((line, index) => (
          <div
            key={index}
            className={cn(
              "min-w-max pr-4",
              marked?.has(index + 1) && "bg-track",
            )}
          >
            <span
              aria-hidden
              className="text-muted-foreground mr-4 inline-block w-10 text-right select-none"
            >
              {index + 1}
            </span>
            {line || " "}
          </div>
        ))}
    </pre>
  );
}
