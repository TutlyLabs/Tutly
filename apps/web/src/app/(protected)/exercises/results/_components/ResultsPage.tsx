import { useState } from "react";
import Link from "next/link";
import { ChevronRight, CodeXml, Pencil, Play } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { SearchBox } from "@/components/teach/SearchBox";
import { ShareBar } from "@/components/teach/ShareBar";
import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Parts } from "@tutly/ui/parts";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { TabRow } from "@tutly/ui/tab-row";

import {
  finds,
  GROUPS,
  isIn,
  resultsHref,
  whenWords,
  type Group,
  type Results,
  type Student,
} from "../_lib/results";
import { PAGE, ResultsSkeleton } from "./ResultsSkeleton";
import { ChangedTests, HandedIn, MostFailAt, Similar } from "./SidePanels";

const FIRST_ROWS = 8;
const LOOK_AGAIN_MS = 5000;

const isMoving = ({ students, outdated }: Results) =>
  outdated.isRunning || students.some(({ isWaiting }) => isWaiting);

export default function ResultsPage({ id }: { id: string }) {
  const { data, isError, refetch } = api.exercises.howItWent.useQuery(
    { id },
    {
      refetchInterval: ({ state }) =>
        state.data && isMoving(state.data) ? LOOK_AGAIN_MS : false,
    },
  );
  const isPractice = data?.isOnlyPractice ?? false;
  useHeading(
    isPractice ? "Exercises" : "Assignments",
    isPractice ? "/exercises" : "/tutor/assignments",
  );
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <ResultsSkeleton />
    );
  return (
    <div className={PAGE}>
      <Title results={data} />
      <div>
        {data.students.length === 0 ? (
          <EmptyState thing="books" title="No students yet">
            Everybody in the course shows up here with their result.
          </EmptyState>
        ) : (
          <Students id={id} students={data.students} />
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <ChangedTests results={data} />
        <MostFailAt results={data} />
        <HandedIn results={data} />
        <Similar id={id} />
      </div>
    </div>
  );
}

function Title({ results }: { results: Results }) {
  const { id, title, course, classNumber, tests, points, canEdit } = results;
  return (
    <header className="flex flex-wrap items-center gap-4 lg:col-span-2">
      <span
        aria-hidden
        className="bg-soft text-muted-foreground grid size-11 shrink-0 place-items-center rounded-xl md:size-14 md:rounded-2xl"
      >
        <CodeXml className="size-5.5" />
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="text-title truncate">{title}</h1>
        <Parts className="text-muted-foreground">
          {course.title}
          {classNumber && `Class ${classNumber}`}
          {`${plural(tests, "test")}, ${plural(points, "point")}`}
        </Parts>
      </div>
      <div className="flex gap-2 max-md:w-full max-md:*:flex-1">
        <Button asChild variant="secondary">
          <Link href={`/exercises/solve?id=${id}`}>
            <Play className="fill-current" />
            Try it
          </Link>
        </Button>
        {canEdit && (
          <Button asChild variant="secondary">
            <Link href={`/exercises/edit?id=${id}`}>
              <Pencil />
              Edit
            </Link>
          </Button>
        )}
      </div>
    </header>
  );
}

const NOBODY: Record<Group, string> = {
  HANDED_IN: "Nobody has handed in yet.",
  ALL_PASS: "Nobody passes all tests yet.",
  NOT_YET: "Everybody who has handed in passes all tests.",
  NOT_STARTED: "Everybody has handed in.",
};

function Students({ id, students }: { id: string; students: Student[] }) {
  const [group, setGroup] = useState<Group>(
    students.some(isIn.HANDED_IN) ? "HANDED_IN" : "NOT_STARTED",
  );
  const [search, setSearch] = useState("");
  const [showsAll, setShowsAll] = useState(false);
  const inGroup = students.filter(isIn[group]);
  const found = inGroup.filter(finds(search));
  const shown = showsAll ? found : found.slice(0, FIRST_ROWS);
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <TabRow<Group>
          quiet
          label="Which students"
          value={group}
          onChange={setGroup}
          tabs={(Object.keys(GROUPS) as Group[]).map((name) => ({
            name,
            label: GROUPS[name],
            count: students.filter(isIn[name]).length,
          }))}
        />
        {students.length > FIRST_ROWS && (
          <SearchBox
            label="Name or roll number"
            value={search}
            onChange={setSearch}
            className="w-full md:w-55"
          />
        )}
      </div>
      {shown.length === 0 ? (
        <p className="text-muted-foreground py-6">
          {inGroup.length > 0
            ? `Nobody here is called “${search.trim()}”.`
            : NOBODY[group]}
        </p>
      ) : (
        <ul className="divide-line divide-y">
          {shown.map((student) => (
            <StudentRow key={student.id} id={id} student={student} />
          ))}
        </ul>
      )}
      {shown.length < found.length && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setShowsAll(true)}
        >
          Show all {found.length}
        </Button>
      )}
    </>
  );
}

function StudentRow({ id, student }: { id: string; student: Student }) {
  const { name, username, image, handIns, lastAt, savedAt } = student;
  const { passed, total, isWaiting } = student;
  const hasHandedIn = handIns > 0;
  const facts = hasHandedIn ? (
    <>
      <span className="md:text-foreground">{plural(handIns, "hand-in")}</span>
      <span aria-hidden className="md:hidden">
        {" · "}
      </span>
      <span className="md:text-muted-foreground md:text-small md:block">
        {lastAt && whenWords(lastAt)}
      </span>
    </>
  ) : (
    savedAt && `Has begun, ${whenWords(savedAt)}`
  );
  const row = (
    <>
      <PersonAvatar accountId={student.id} src={image} size={40} />
      <div className="min-w-0">
        <p className="text-item truncate underline-offset-4 group-hover:underline">
          {name}
        </p>
        <p className="text-muted-foreground text-small truncate">{username}</p>
        <p className="text-muted-foreground text-small truncate md:hidden">
          {facts}
        </p>
      </div>
      {total !== null && passed !== null ? (
        <ShareBar
          value={passed}
          max={total}
          label={`Tests that pass for ${name}`}
          className="w-22 md:w-37.5"
        />
      ) : (
        <p className="text-muted-foreground text-small w-22 md:w-37.5">
          {hasHandedIn && (isWaiting ? "Being checked" : "Did not run")}
        </p>
      )}
      <p className="w-29 text-right text-[0.90625rem] max-md:hidden">{facts}</p>
      {hasHandedIn && (
        <ChevronRight
          aria-hidden
          className="text-muted-foreground size-4.5 max-md:hidden"
        />
      )}
    </>
  );
  const className =
    "group grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 py-3 md:grid-cols-[2.5rem_minmax(0,1fr)_auto_auto_1.125rem] md:gap-x-3.5";
  return (
    <li data-slot="row">
      {hasHandedIn ? (
        <Link
          href={resultsHref(id, { student: username })}
          className={className}
        >
          {row}
        </Link>
      ) : (
        <div className={className}>{row}</div>
      )}
    </li>
  );
}
