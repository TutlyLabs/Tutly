import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import CodeEditor from "@/components/exercise/CodeEditor";
import {
  didNotStart,
  NotStarted,
  TestTabs,
} from "@/components/exercise/ExerciseResult";
import { marksOf, ownFile } from "@/components/exercise/explain";
import {
  Changes,
  statusWords,
  when,
  type Attempt,
} from "@/components/exercise/HandIns";
import { Says, TestDetails } from "@/components/exercise/TestDetails";
import { OUTCOMES, passWords } from "@/components/exercise/words";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Section, SectionAction } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";
import { LANGUAGES } from "@tutly/utils/code-run";

import { isIn, resultsHref } from "../_lib/results";
import { PAGE, ResultsSkeleton } from "./ResultsSkeleton";

type HandInsOf = RouterOutputs["exercises"]["handInsOf"];
type HandIn = RouterOutputs["exercises"]["attempt"];

export default function StudentPage({
  id,
  username,
}: {
  id: string;
  username: string;
}) {
  const { data, isError, refetch } = api.exercises.handInsOf.useQuery({
    id,
    username,
  });
  const [chosen, setChosen] = useState<string | null>(null);
  useHeading(data?.exercise.title ?? "Results", resultsHref(id));
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ResultsSkeleton />
    );
  const { person, exercise, attempts, countedId } = data;
  const attempt =
    attempts.find((one) => one.id === (chosen ?? countedId)) ?? attempts[0];
  return (
    <div className={PAGE}>
      <header className="flex items-center gap-3.5 lg:col-span-2">
        <PersonAvatar accountId={person.id} src={person.image} size={52} />
        <div className="min-w-0 flex-1">
          <h1 className="text-title truncate">{person.name}</h1>
          <p className="text-muted-foreground truncate">{person.username}</p>
        </div>
        <Neighbours id={id} username={username} />
      </header>
      {attempt ? (
        <>
          <Panel title="Hand-ins" className="lg:col-start-2 lg:row-start-2">
            <HandInList
              attempts={attempts}
              value={attempt.id}
              countedId={countedId}
              onChange={setChosen}
            />
          </Panel>
          <OneHandIn
            key={attempt.id}
            exercise={exercise}
            attempt={attempt}
            before={attempts[attempts.indexOf(attempt) + 1]}
          />
        </>
      ) : (
        <p className="text-muted-foreground">Nothing handed in yet.</p>
      )}
    </div>
  );
}

/** The next student who has handed in, in the order of the list. */
function Neighbours({ id, username }: { id: string; username: string }) {
  const { data } = api.exercises.howItWent.useQuery(
    { id },
    { staleTime: 60_000 },
  );
  const students = data?.students.filter(isIn.HANDED_IN) ?? [];
  const at = students.findIndex((student) => student.username === username);
  if (at < 0 || students.length < 2) return null;
  const steps = [
    { name: "Student before", to: students[at - 1], Icon: ChevronLeft },
    { name: "Next student", to: students[at + 1], Icon: ChevronRight },
  ];
  return (
    <nav aria-label="Students" className="flex items-center gap-1.5">
      <span className="text-muted-foreground text-small mr-1.5 max-md:hidden">
        {at + 1} of {students.length}
      </span>
      {steps.map(({ name, to, Icon }) => (
        <Button
          key={name}
          asChild={to !== undefined}
          disabled={!to}
          variant="secondary"
          size="icon"
          aria-label={to ? `${name}: ${to.name}` : name}
        >
          {to ? (
            <Link href={resultsHref(id, { student: to.username })} replace>
              <Icon />
            </Link>
          ) : (
            <Icon />
          )}
        </Button>
      ))}
    </nav>
  );
}

function HandInList({
  attempts,
  value,
  countedId,
  onChange,
}: {
  attempts: Attempt[];
  value: string;
  countedId: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <ul className="-mx-2.5 grid gap-0.75">
      {attempts.map((attempt) => (
        <li key={attempt.id}>
          <button
            type="button"
            aria-pressed={attempt.id === value}
            onClick={() => onChange(attempt.id)}
            className={cn(
              "hover:bg-track/60 flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-150",
              attempt.id === value && "bg-track hover:bg-track",
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="text-item block truncate">
                {when(attempt.handedInAt)}
              </span>
              <span className="text-muted-foreground text-small block">
                {statusWords(attempt)}
              </span>
            </span>
            {attempt.id === countedId && attempts.length > 1 && (
              <span className="bg-background rounded-chip px-2.25 py-0.5 text-[0.8125rem] font-medium">
                Counts
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

const ROW_PX = 21.6;

function OneHandIn({
  exercise,
  attempt,
  before,
}: {
  exercise: HandInsOf["exercise"];
  attempt: Attempt;
  before?: Attempt;
}) {
  const [showsChanges, setShowsChanges] = useState(false);
  const { data, isError, refetch } = api.exercises.attempt.useQuery({
    attemptId: attempt.id,
  });
  const marks = useMemo(
    () =>
      data
        ? marksOf(data.language, ownFile(exercise.kind, data.language), {
            status:
              data.compile && didNotStart(data.tests ?? [])
                ? "DID_NOT_COMPILE"
                : "DONE",
            compile: data.compile ?? undefined,
            results: (data.tests ?? []).map(({ id, outcome, details }) => ({
              id,
              outcome,
              ...details,
            })),
          })
        : [],
    [data, exercise.kind],
  );
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <Skeleton className="h-96 rounded-2xl" />
    );
  const lines = data.code.split("\n").length;
  return (
    <div className="min-w-0 lg:row-start-2">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h2 className="text-section">
          {showsChanges && before
            ? `From hand-in ${before.number} to ${attempt.number}`
            : `Written in ${LANGUAGES[data.language].name}`}
        </h2>
        {before && (
          <SectionAction
            aria-pressed={showsChanges}
            onClick={() => setShowsChanges((now) => !now)}
          >
            {showsChanges ? "The whole code" : "What changed"}
          </SectionAction>
        )}
      </div>
      {showsChanges && before ? (
        <Changes from={before} to={attempt} />
      ) : (
        <div
          className="bg-panel max-h-[70dvh] overflow-hidden rounded-2xl"
          style={{ height: Math.max(lines, 6) * ROW_PX + 40 }}
        >
          <CodeEditor
            readOnly
            wraps={false}
            language={data.language}
            label={`Code of hand-in ${attempt.number}`}
            value={data.code}
            marks={marks}
            size={13.5}
          />
        </div>
      )}
      <Tests exercise={exercise} handIn={data} />
    </div>
  );
}

/** The boxes inside are white on a desktop and grey on a phone. */
const GROUND = "md:bg-panel md:rounded-2xl md:p-4.5";

function Tests({
  exercise,
  handIn,
}: {
  exercise: HandInsOf["exercise"];
  handIn: HandIn;
}) {
  const tests = handIn.tests ?? [];
  const failed = tests.find(({ outcome }) => outcome !== "PASSED");
  const [chosen, setChosen] = useState((failed ?? tests[0])?.id);
  const { result, language, compile } = handIn;
  if (!result)
    return (
      <Section title="Tests">
        <p className="text-muted-foreground">{statusWords(handIn)}.</p>
      </Section>
    );
  const points = (
    <span className="text-muted-foreground text-small">
      {result.score} of {result.maxScore} points
    </span>
  );
  if (compile && didNotStart(tests))
    return (
      <Section title="It does not start" aside={points}>
        <div className={GROUND}>
          <NotStarted
            exercise={exercise}
            run={{
              language,
              result: { status: "DID_NOT_COMPILE", compile, results: [] },
            }}
          />
        </div>
      </Section>
    );
  const test = tests.find(({ id }) => id === chosen);
  const example = exercise.examples.find(({ id }) => id === chosen);
  return (
    <Section title={passWords(result.passed, result.total)} aside={points}>
      <div className={cn("grid gap-3.5", GROUND)}>
        <TestTabs
          isSmall
          value={chosen ?? ""}
          onChange={setChosen}
          tests={tests.map(({ id, number, outcome }) => ({
            id,
            label: String(number),
            isPassed: outcome === "PASSED",
          }))}
        />
        {test && !example && (
          <Says title={`Test ${test.number} ${OUTCOMES[test.outcome]}`}>
            It is no longer part of the exercise.
          </Says>
        )}
        {test && example && test.isHidden && (
          <Says title={`Test ${test.number} ${OUTCOMES[test.outcome]}`}>
            It is hidden from students, so only how it ended is kept.
          </Says>
        )}
        {test && example && (
          <TestDetails
            exercise={exercise}
            example={example}
            language={language}
            answerTitle="Printed"
            result={
              test.isHidden
                ? undefined
                : { outcome: test.outcome, ...test.details }
            }
          />
        )}
      </div>
    </Section>
  );
}
