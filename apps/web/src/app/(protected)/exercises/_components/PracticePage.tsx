import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, Plus } from "lucide-react";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { SearchBox } from "@/components/teach/SearchBox";
import { plural } from "@/lib/plural";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Parts } from "@tutly/ui/parts";
import { Progress } from "@tutly/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import {
  byLevel,
  isWanted,
  LEVELS,
  nextOf,
  topicsOf,
  type Exercise,
  type Level,
  type Practice,
  type Topic,
} from "../_lib/practice";
import { PAGE, PracticeSkeleton } from "./PracticeSkeleton";

const NEW = "/exercises/edit?practice=1";
const hrefOf = (id: string, isStudent: boolean) =>
  `/exercises/${isStudent ? "solve" : "results"}?id=${id}`;

interface Props {
  isStudent: boolean;
  mayWrite: boolean;
}

export default function PracticePage(props: Props) {
  return (
    <>
      <PhoneTitle>Exercises</PhoneTitle>
      <Content {...props} />
    </>
  );
}

function Content({ isStudent, mayWrite }: Props) {
  const { data, isError, refetch } = api.exercises.practice.useQuery();
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <PracticeSkeleton />
    );
  if (data.exercises.length === 0)
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <EmptyState
          thing="memo"
          title="Nothing to practise yet"
          action={
            mayWrite && (
              <Button asChild>
                <Link href={NEW}>
                  <Plus />
                  New exercise
                </Link>
              </Button>
            )
          }
        >
          {isStudent
            ? "Exercises that your teachers put here do not count for marks. You can try them as often as you like."
            : "Exercises here do not count for marks. Students try them as often as they like."}
        </EmptyState>
      </div>
    );
  return <List data={data} isStudent={isStudent} mayWrite={mayWrite} />;
}

type LevelTab = Level | "ALL";
const ALL_COURSES = "all";
/** With fewer nobody has to search. */
const MANY = 12;

function List({
  data: { exercises, courses },
  isStudent,
  mayWrite,
}: Props & { data: Practice }) {
  const [level, setLevel] = useState<LevelTab>("ALL");
  const [text, setText] = useState("");
  const [courseId, setCourseId] = useState(ALL_COURSES);
  const inCourse = exercises.filter(
    isWanted({
      text: "",
      level: null,
      courseId: courseId === ALL_COURSES ? null : courseId,
    }),
  );
  const topics = topicsOf(inCourse);
  const next = isStudent ? nextOf(topics) : null;
  const levels = byLevel(inCourse);
  const isFiltered = level !== "ALL" || text.trim() !== "";
  const shown = isFiltered
    ? topicsOf(
        inCourse.filter(
          isWanted({
            text,
            level: level === "ALL" ? null : level,
            courseId: null,
          }),
        ),
      )
    : topics;
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const first =
    topics.find((topic) => next && topic.exercises.includes(next)) ?? topics[0];

  return (
    <div className={PAGE}>
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          {levels.length > 1 && (
            <TabRow<LevelTab>
              quiet
              label="Level"
              value={level}
              onChange={setLevel}
              tabs={[
                { name: "ALL", label: "All" },
                ...levels.map(({ level, total }) => ({
                  name: level,
                  label: LEVELS[level],
                  count: total,
                })),
              ]}
            />
          )}
          <div className="flex min-w-0 flex-wrap gap-2 max-md:w-full max-md:*:flex-1">
            {courses.length > 1 && (
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger aria-label="Course" className="md:w-52">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_COURSES}>All courses</SelectItem>
                  {courses.map(({ id, title }) => (
                    <SelectItem key={id} value={id}>
                      {title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {exercises.length > MANY && (
              <SearchBox
                label="Name or topic"
                value={text}
                onChange={setText}
                className="md:w-55"
              />
            )}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="text-muted-foreground py-6">
            {text.trim()
              ? `Nothing here is called “${text.trim()}”.`
              : "Nothing here."}
          </p>
        ) : (
          <div className="border-line border-b">
            {shown.map((topic) => {
              const key = topic.name ?? "";
              const isOpen =
                isFiltered ||
                shown.length === 1 ||
                (opened[key] ?? topic.name === first?.name);
              return (
                <TopicRows
                  key={key}
                  topic={topic}
                  isStudent={isStudent}
                  isOpen={isOpen}
                  onToggle={() =>
                    setOpened((now) => ({ ...now, [key]: !isOpen }))
                  }
                  nextId={next?.id}
                />
              );
            })}
          </div>
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-lg:order-first">
        {isStudent ? (
          <Progressed exercises={inCourse} levels={levels} next={next} />
        ) : (
          <ForStaff exercises={inCourse} mayWrite={mayWrite} />
        )}
      </div>
    </div>
  );
}

function Circle({ isDone }: { isDone: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6.5 shrink-0 place-items-center rounded-full",
        isDone
          ? "bg-primary text-primary-foreground"
          : "inset-ring-input inset-ring-[1.5px]",
      )}
    >
      {isDone && <Check className="size-3.75 stroke-3" />}
    </span>
  );
}

function TopicRows({
  topic: { name, exercises, solved },
  isStudent,
  isOpen,
  onToggle,
  nextId,
}: {
  topic: Topic;
  isStudent: boolean;
  isOpen: boolean;
  onToggle: () => void;
  nextId?: string;
}) {
  const isDone = isStudent && solved === exercises.length;
  return (
    <section className="border-line border-t">
      <h2>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex w-full cursor-pointer items-center gap-3.5 py-3.5 text-left"
        >
          {isStudent && <Circle isDone={isDone} />}
          <span
            className={cn(
              "text-section min-w-0 flex-1 truncate",
              isDone && !isOpen && "text-muted-foreground",
            )}
          >
            {name ?? "Other"}
          </span>
          <span className="text-muted-foreground text-small">
            {isStudent && solved > 0
              ? `${solved} of ${exercises.length}`
              : exercises.length}
            {isDone && <span className="sr-only">, all solved</span>}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "text-muted-foreground size-4.5 transition-transform duration-150",
              isOpen && "rotate-180",
            )}
          />
        </button>
      </h2>
      {isOpen && (
        <ul
          className={cn("divide-line mb-3 divide-y", isStudent && "md:ml-10")}
        >
          {exercises.map((exercise) => (
            <Row
              key={exercise.id}
              exercise={exercise}
              isStudent={isStudent}
              isNext={exercise.id === nextId}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Row({
  exercise,
  isStudent,
  isNext,
}: {
  exercise: Exercise;
  isStudent: boolean;
  isNext: boolean;
}) {
  const { id, title, difficulty, isSolved, passed, total } = exercise;
  const { handedInAt, savedAt, tried, solved } = exercise;
  const href = hrefOf(id, isStudent);
  return (
    <li
      data-slot="row"
      className="group relative flex items-center gap-3.5 py-3"
    >
      {isStudent && <Circle isDone={isSolved} />}
      <div className="min-w-0 flex-1">
        <p className={cn("text-item truncate", isSolved && "font-normal")}>
          <Link
            href={href}
            className="underline-offset-4 group-hover:underline after:absolute after:inset-0"
          >
            {title}
          </Link>
          {isSolved && <span className="sr-only">, solved</span>}
        </p>
        <Parts className="text-muted-foreground text-small">
          {difficulty && LEVELS[difficulty]}
          {!isStudent
            ? tried === 0
              ? "Nobody has tried it yet"
              : `${solved} of ${tried} who tried it ${tried === 1 ? "has" : "have"} solved it`
            : !isSolved &&
              (passed !== null
                ? `${passed} of ${total} tests pass`
                : savedAt && "Begun")}
        </Parts>
      </div>
      {isSolved && handedInAt ? (
        <span className="text-muted-foreground text-small shrink-0">
          {capital(dayName(handedInAt))}
        </span>
      ) : isNext ? (
        <Button asChild variant="secondary" size="sm" className="relative">
          <Link href={href} tabIndex={-1} aria-hidden>
            Open
          </Link>
        </Button>
      ) : (
        <ChevronRight
          aria-hidden
          className="text-muted-foreground size-4.5 shrink-0"
        />
      )}
    </li>
  );
}

function Progressed({
  exercises,
  levels,
  next,
}: {
  exercises: Exercise[];
  levels: ReturnType<typeof byLevel>;
  next: Exercise | null;
}) {
  const solved = exercises.filter(({ isSolved }) => isSolved).length;
  return (
    <Panel>
      <p className="text-title mb-2.5">
        {solved}{" "}
        <span className="text-muted-foreground text-base font-normal tracking-normal">
          of {exercises.length} solved
        </span>
      </p>
      <Progress
        value={solved}
        max={exercises.length}
        label="Exercises solved"
      />
      {levels.length > 1 && (
        <div className="mt-3 max-lg:hidden">
          <Facts
            items={levels.map(({ level, solved, total }) => ({
              name: LEVELS[level],
              value: <OutOf value={solved} of={total} />,
            }))}
          />
        </div>
      )}
      {next ? (
        <Button asChild className="mt-4 w-full">
          <Link href={hrefOf(next.id, true)}>
            <span className="truncate">
              {next.passed !== null || next.savedAt
                ? "Go on with"
                : "Start with"}{" "}
              {next.title}
            </span>
          </Link>
        </Button>
      ) : (
        <p className="text-muted-foreground mt-3">
          That is all of them. Well done.
        </p>
      )}
    </Panel>
  );
}

function ForStaff({
  exercises,
  mayWrite,
}: {
  exercises: Exercise[];
  mayWrite: boolean;
}) {
  const topics = topicsOf(exercises).filter(({ name }) => name !== null);
  return (
    <Panel>
      <p className="text-section">
        {plural(exercises.length, "exercise")}
        {topics.length > 0 && ` in ${plural(topics.length, "topic")}`}
      </p>
      {mayWrite && (
        <Button asChild className="mt-3.5 w-full">
          <Link href={NEW}>
            <Plus />
            New exercise
          </Link>
        </Button>
      )}
    </Panel>
  );
}
