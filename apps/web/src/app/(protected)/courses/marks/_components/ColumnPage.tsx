"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipboardPaste } from "lucide-react";

import { Navigate } from "@/components/auth/Navigate";
import { useHeading } from "@/components/shell/heading";
import { SearchBox } from "@/components/teach/SearchBox";
import { api } from "@/trpc/react";
import { capital, dayName } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Rows } from "@tutly/ui/row";
import { SectionAction } from "@tutly/ui/section";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import { CourseSkeleton } from "../../_components/student/CourseSkeleton";
import type { Book, Column } from "./book";
import { averageOf, scoreIn } from "./book";
import { ColumnDialog } from "./ColumnDialog";
import { marksHref } from "./hrefs";
import { MarkRow } from "./MarkRow";
import { PasteDialog } from "./PasteDialog";
import { useSaveMarks } from "./use-save-marks";

const FIRST_ROWS = 50;

const fieldsIn = (list: HTMLElement | null) => [
  ...(list?.querySelectorAll<HTMLInputElement>("[data-mark]") ?? []),
];

function goTo(field: HTMLInputElement | undefined) {
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center", behavior: "smooth" });
}

/** One column on one page, to type the marks one after the other. */
export default function ColumnPage({
  courseId,
  columnId,
}: {
  courseId: string;
  columnId: string;
}) {
  useHeading("Marks", marksHref(courseId));
  const { data, isError, refetch } = api.marks.book.useQuery({ courseId });
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <CourseSkeleton />
    );
  }
  const column = data.columns.find(({ id }) => id === columnId);
  if (!column || !data.canType) return <Navigate to={marksHref(courseId)} />;
  return <Typing courseId={courseId} book={data} column={column} />;
}

function Typing({
  courseId,
  book: { students },
  column,
}: {
  courseId: string;
  book: Book;
  column: Column;
}) {
  const { id: columnId, name, outOf } = column;
  const { unsaved, save } = useSaveMarks(courseId, columnId);
  const [dialog, setDialog] = useState<"paste" | "edit">();
  const [search, setSearch] = useState("");
  const [showsAll, setShowsAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);

  const people = useMemo(() => {
    const stored = scoreIn(columnId);
    return students.map((student) => {
      const { person } = student;
      const own = unsaved.get(person.username);
      return {
        person,
        score: own ? own.score : stored(student),
        hasFailed: own?.hasFailed ?? false,
      };
    });
  }, [students, unsaved, columnId]);
  const words = search.trim().toLowerCase();
  const found = people.filter(({ person }) =>
    `${person.name} ${person.username}`.toLowerCase().includes(words),
  );
  const visible = showsAll ? found : found.slice(0, FIRST_ROWS);
  const hidden = found.length - visible.length;

  const waitsFor = useRef<number>(null);
  const toNext = useCallback(
    (from: HTMLInputElement) => {
      const all = fieldsIn(list.current);
      const next = all.indexOf(from) + 1;
      if (all[next]) return goTo(all[next]);
      from.blur();
      if (hidden === 0) return;
      waitsFor.current = next;
      setShowsAll(true);
    },
    [hidden],
  );
  useEffect(() => {
    if (!showsAll || waitsFor.current === null) return;
    goTo(fieldsIn(list.current)[waitsFor.current]);
    waitsFor.current = null;
  }, [showsAll]);

  const known = people.filter(
    ({ score, hasFailed }) => score !== undefined && !hasFailed,
  );
  return (
    <div className="mx-auto max-w-[73.5rem] lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
              {name}
            </h1>
            <p className="text-muted-foreground mt-1 text-[0.9375rem] max-md:hidden">
              Enter goes to the next student.
            </p>
          </div>
          {students.length > 20 && (
            <SearchBox
              label="Name or roll number"
              value={search}
              onChange={setSearch}
              className="w-full md:w-62.5"
            />
          )}
        </div>
        {found.length === 0 && (
          <p className="text-muted-foreground py-6">
            {students.length === 0
              ? "Nobody is in this course yet."
              : `Nobody here is called “${search.trim()}”.`}
          </p>
        )}
        <Rows ref={list}>
          {visible.map(({ person, score, hasFailed }) => (
            <MarkRow
              key={person.id}
              person={person}
              score={score}
              hasFailed={hasFailed}
              outOf={outOf}
              onSave={save}
              onNext={toNext}
            />
          ))}
        </Rows>
        {hidden > 0 && (
          <Button
            variant="secondary"
            className="mt-3.5 w-full"
            onClick={() => setShowsAll(true)}
          >
            Show all {found.length}
          </Button>
        )}
      </div>
      <aside className="grid content-start gap-4 max-lg:mt-8">
        <Panel>
          <h2 className="mb-3 text-base font-semibold tracking-[-0.015em]">
            {known.length === students.length && students.length > 0
              ? "Everybody has a mark"
              : `${known.length} of ${students.length} have a mark`}
          </h2>
          <Progress
            value={known.length}
            max={students.length}
            label="Students with a mark"
            className="mb-2.5"
          />
          <Facts
            items={[
              { name: "Out of", value: outOf },
              ...(column.date
                ? [
                    {
                      name: "Date",
                      value: capital(dayName(new Date(column.date))),
                    },
                  ]
                : []),
              {
                name: "Average",
                value: averageOf(known.map(({ score }) => score)) ?? "–",
              },
            ]}
          />
          <Button
            variant="secondary"
            className="mt-3 w-full"
            onClick={() => setDialog("paste")}
          >
            <ClipboardPaste />
            Paste from Excel
          </Button>
          <div className="mt-3 text-center">
            <SectionAction onClick={() => setDialog("edit")}>
              Edit this column
            </SectionAction>
          </div>
        </Panel>
        <StudentsSeeIt courseId={courseId} column={column} />
      </aside>
      {dialog === "paste" && (
        <PasteDialog
          courseId={courseId}
          column={column}
          people={people}
          onClose={() => setDialog(undefined)}
        />
      )}
      {dialog === "edit" && (
        <ColumnDialog
          courseId={courseId}
          column={column}
          marks={known.length}
          onClose={() => setDialog(undefined)}
        />
      )}
    </div>
  );
}

function StudentsSeeIt({
  courseId,
  column,
}: {
  courseId: string;
  column: Column;
}) {
  const utils = api.useUtils();
  const save = api.marks.saveColumn.useMutation({
    onSuccess: () => utils.marks.book.invalidate({ courseId }),
    onError: (error) => toast.failed("change that", error),
  });
  const isOpen = save.isPending ? save.variables.isOpen : column.isOpen;
  return (
    <Panel>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="students-see-it" className="font-semibold">
          Students see it
        </label>
        <Switch
          id="students-see-it"
          checked={isOpen}
          disabled={save.isPending}
          onCheckedChange={(isOn) =>
            save.mutate({ ...column, courseId, isOpen: isOn })
          }
        />
      </div>
      <p className="text-muted-foreground mt-2 text-[0.90625rem]">
        {isOpen
          ? "Each student sees only their own mark."
          : "Off until you switch it on. Each student sees only their own mark."}
      </p>
    </Panel>
  );
}
