"use client";

import { useId, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";

import { useKeepsRight } from "@/lib/permissions/client";
import { splitEvenly } from "@/lib/split-evenly";
import { api, type RouterInputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import type { Source } from "./ChooseList";
import { Columns } from "./Columns";
import { EditRow } from "./EditRow";
import { rowsOf, type ListRow } from "./read-list";

type Role = RouterInputs["people"]["create"]["role"];

export interface Added {
  /** Accounts that did not exist before, and have no password yet. */
  created: string[];
  known: number;
  /** The title of the course they are in now. */
  course: string | undefined;
  /** How many new ones each mentor got: the fewest and the most. */
  perMentor: [number, number] | null;
}

const NO_COURSE = "none";
const NOBODY: ListRow[] = [];
const FIRST_PROBLEMS = 10;
/** What the server takes in one go. */
const MOST = 2000;
const AT_ONCE = 1000;

const ROLES: { role: Role; label: string }[] = [
  { role: "STUDENT", label: "Students" },
  { role: "MENTOR", label: "Mentors" },
  { role: "INSTRUCTOR", label: "Instructors" },
];

/** What would happen to every row, before anything does. */
export function CheckList({
  source: { file, list },
  courseId: firstCourse,
  onBack,
  onAdded,
}: {
  source: Source;
  courseId: string | undefined;
  onBack: () => void;
  onAdded: (added: Added) => void;
}) {
  const [uses, setUses] = useState(list.uses);
  const [edits, setEdits] = useState<ReadonlyMap<number, ListRow>>(new Map());
  const [leftOut, setLeftOut] = useState<ReadonlySet<number>>(new Set());
  const [editing, setEditing] = useState<{ row: ListRow; text: string }>();
  const [allProblems, setAllProblems] = useState(false);

  const rows = useMemo(
    () =>
      rowsOf({ ...list, uses })
        .map((row) => edits.get(row.row) ?? row)
        .filter(
          ({ row, username, name, email }) =>
            !leftOut.has(row) && Boolean(username || name || email),
        ),
    [list, uses, edits, leftOut],
  );
  const hasNumbers = uses.includes("username");
  const isTooLong = rows.length > MOST;
  const { checked, isUpToDate, isError, again } = useChecked(
    hasNumbers && !isTooLong ? rows : NOBODY,
  );

  const pairs = checked
    ? checked.rows.map((row, i) => ({ row, result: checked.results[i]! }))
    : [];
  const fresh = pairs.filter(({ result }) => result.kind === "new");
  const known = pairs.flatMap(({ result }) =>
    result.kind === "known" ? [result.person] : [],
  );
  const problems = pairs.flatMap(({ row, result }) =>
    result.kind === "problem" ? [{ row, text: result.text }] : [],
  );
  const leaveOut = (numbers: number[]) =>
    setLeftOut((before) => new Set([...before, ...numbers]));

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
      <div className="min-w-0">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] md:text-[1.625rem]">
          Which column is what?
        </h1>
        <p className="text-muted-foreground mt-1 mb-4 text-[0.9375rem]">
          Tutly has made a guess. Change it if a column is wrong.
        </p>
        <Columns list={{ ...list, uses }} onChange={setUses} />
        {!hasNumbers && (
          <p className="mt-4 text-[0.9375rem]">
            Choose the column with the roll numbers. Everybody signs in with it.
          </p>
        )}
        {isTooLong && (
          <p className="mt-4 text-[0.9375rem]">
            At most {MOST.toLocaleString("en-IN")} people fit into one list. Add
            them in parts.
          </p>
        )}
        {isError && <LoadError onRetry={again} className="mt-7" />}
        {problems.length > 0 && (
          <Section
            title="To check"
            aside={
              problems.length > 1 ? (
                <SectionAction
                  onClick={() => leaveOut(problems.map(({ row }) => row.row))}
                >
                  Leave out all {problems.length}
                </SectionAction>
              ) : undefined
            }
          >
            <Rows>
              {problems
                .slice(0, allProblems ? undefined : FIRST_PROBLEMS)
                .map(({ row, text }) => (
                  <Row
                    key={row.row}
                    className="flex-wrap max-md:*:nth-2:basis-[calc(100%-3.25rem)] md:flex-nowrap"
                    lead={
                      <RowMark>
                        <CircleAlert />
                      </RowMark>
                    }
                    title={`Row ${row.row}, ${row.name || "no name"}`}
                    facts={text}
                  >
                    <Button
                      variant="secondary"
                      size="sm"
                      className="max-md:ml-13"
                      aria-label={`Edit row ${row.row}`}
                      onClick={() => setEditing({ row, text })}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Leave out row ${row.row}`}
                      onClick={() => leaveOut([row.row])}
                    >
                      Leave out
                    </Button>
                  </Row>
                ))}
            </Rows>
            {!allProblems && problems.length > FIRST_PROBLEMS && (
              <Button
                variant="secondary"
                className="mt-3.5 w-full"
                onClick={() => setAllProblems(true)}
              >
                Show all {problems.length}
              </Button>
            )}
          </Section>
        )}
      </div>
      <aside className="flex flex-col gap-4 max-lg:mt-8">
        <Add
          fresh={fresh.map(({ row }) => row)}
          known={known.map(({ username }) => username)}
          problems={problems.length}
          isReady={isUpToDate}
          firstCourse={firstCourse}
          onAdded={onAdded}
          onFailed={again}
        />
        <Panel className="flex items-center gap-3">
          <p className="min-w-0 flex-1 leading-[1.4]">
            <b className="block truncate text-[0.9375rem] font-semibold">
              {file ?? "Pasted list"}
            </b>
            <span className="text-muted-foreground text-small">
              {list.rows.length} {list.rows.length === 1 ? "row" : "rows"}
              {leftOut.size > 0 && `, ${leftOut.size} left out`}
            </span>
          </p>
          <Button variant="secondary" size="sm" onClick={onBack}>
            Change
          </Button>
        </Panel>
      </aside>
      {editing && (
        <EditRow
          row={editing.row}
          problem={editing.text}
          onSave={(row) => {
            setEdits((before) => new Map(before).set(row.row, row));
            setEditing(undefined);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  );
}

/** Asks the server about the rows as they are now, a moment after a change. */
function useChecked(rows: ListRow[]) {
  const settled = useDebounce(rows, 250);
  const { client } = api.useUtils();
  // Too long for the address of a query, so it goes as a mutation.
  const { data, isError, isPlaceholderData, isFetching, refetch } = useQuery({
    queryKey: ["people", "check-list", settled],
    queryFn: async () => ({
      rows: settled,
      results: await client.people.checkList.mutate({ rows: settled }),
    }),
    enabled: settled.length > 0,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
  return {
    checked: rows.length > 0 ? data : undefined,
    /** What is shown belongs to the rows as they are now. */
    isUpToDate:
      data !== undefined &&
      !isPlaceholderData &&
      !isFetching &&
      settled === rows,
    isError,
    again: () => void refetch(),
  };
}

function Add({
  fresh,
  known,
  problems,
  isReady,
  firstCourse,
  onAdded,
  onFailed,
}: {
  fresh: ListRow[];
  known: string[];
  problems: number;
  isReady: boolean;
  firstCourse: string | undefined;
  onAdded: (added: Added) => void;
  /** Some may be in by now, so the list has to be looked at again. */
  onFailed: () => void;
}) {
  const id = useId();
  const [role, setRole] = useState<Role>("STUDENT");
  const mayEnrol = useKeepsRight("instructors_add_people");
  const [chosenCourse, setCourseId] = useState(firstCourse ?? NO_COURSE);
  const courseId = mayEnrol ? chosenCourse : NO_COURSE;
  const [isSplit, setSplit] = useState(true);
  const [isAdding, setAdding] = useState(false);
  /** Kept when a later step fails, so that they still get their passwords. */
  const created = useRef<string[]>([]);

  const { data: courses } = api.staffCourses.list.useQuery();
  const { data: course } = api.staffCourses.page.useQuery(
    { courseId },
    { enabled: courseId !== NO_COURSE },
  );
  const mentors = course?.mentorList ?? [];
  const canSplit =
    role === "STUDENT" && courseId !== NO_COURSE && mentors.length > 0;

  const create = api.people.create.useMutation();
  const enrol = api.staffCourses.addPeople.useMutation();
  const giveMentors = api.staffCourses.giveMentors.useMutation();
  const total = fresh.length + known.length;

  const start = async () => {
    setAdding(true);
    let doing = "add them";
    try {
      const usernames = [...known];
      if (fresh.length > 0) {
        const people = await create.mutateAsync({ role, rows: fresh });
        created.current.push(...people.map((person) => person.id));
        usernames.push(...people.map(({ username }) => username));
      }
      let perMentor: Added["perMentor"] = null;
      if (courseId !== NO_COURSE) {
        doing = "add them to the course";
        const arrived: string[] = [];
        for (let i = 0; i < usernames.length; i += AT_ONCE) {
          const { usernames: added } = await enrol.mutateAsync({
            courseId,
            usernames: usernames.slice(i, i + AT_ONCE),
          });
          arrived.push(...added);
        }
        if (canSplit && isSplit && arrived.length > 0) {
          doing = "split them between the mentors";
          const groups = splitEvenly(
            arrived,
            mentors.map(({ person, students }) => ({
              username: person.username,
              students,
            })),
          );
          await giveMentors.mutateAsync({
            courseId,
            groups: groups.filter((group) => group.usernames.length > 0),
          });
          const sizes = groups.map((group) => group.usernames.length);
          perMentor = [Math.min(...sizes), Math.max(...sizes)];
        }
      }
      onAdded({
        created: created.current,
        known: total - created.current.length,
        course: course?.title,
        perMentor,
      });
    } catch (error) {
      toast.failed(doing, error);
      setAdding(false);
      onFailed();
    }
  };

  const running = courses?.filter(
    ({ isOver, id: one }) => !isOver || one === firstCourse,
  );
  return (
    <Panel
      title={isReady ? `${total + problems} people` : "Looking at the list"}
    >
      <Facts
        items={[
          { name: "New", value: fresh.length },
          ...(known.length > 0
            ? [{ name: "On Tutly already", value: known.length }]
            : []),
          ...(problems > 0 ? [{ name: "To check", value: problems }] : []),
        ]}
      />
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
        <Select value={role} onValueChange={(value) => setRole(value as Role)}>
          <SelectTrigger aria-label="Add them as" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ROLES.map((one) => (
              <SelectItem key={one.role} value={one.role}>
                {one.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {mayEnrol && (
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger aria-label="Course" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_COURSE}>Without a course</SelectItem>
              {running?.map(({ id: one, title }) => (
                <SelectItem key={one} value={one}>
                  <span className="truncate">{title}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {canSplit && (
        <div className="mt-1.5 flex min-h-11 items-center justify-between gap-3">
          <label
            htmlFor={id}
            className="flex-1 cursor-pointer py-2 text-[0.90625rem] font-semibold"
          >
            Split between the mentors
          </label>
          <Switch id={id} checked={isSplit} onCheckedChange={setSplit} />
        </div>
      )}
      <Button
        className="mt-3 w-full"
        disabled={!isReady || total === 0 || isAdding}
        onClick={() => void start()}
      >
        {isAdding ? "Adding" : total > 0 ? `Add ${total}` : "Add"}
      </Button>
      {problems > 0 && (
        <p className="text-muted-foreground text-small mt-3 text-center">
          {problems === 1
            ? "The one to check stays here until you decide."
            : `The ${problems} to check stay here until you decide.`}
        </p>
      )}
    </Panel>
  );
}
