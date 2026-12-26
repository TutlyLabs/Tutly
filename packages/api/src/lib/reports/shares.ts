import type { ReportStudent, StudentSort } from "../../schemas/reports";

export const share = (part: number, whole: number) =>
  whole === 0 ? null : Math.round((part / whole) * 100);

export const sum = <T>(rows: readonly T[], of: (row: T) => number) =>
  rows.reduce((total, row) => total + of(row), 0);

export const attendanceOf = (
  students: readonly Pick<ReportStudent, "attended" | "held">[],
) =>
  share(
    sum(students, ({ attended }) => attended),
    sum(students, ({ held }) => held),
  );

export const handedInBy = (
  students: readonly Pick<ReportStudent, "handedIn" | "work">[],
) =>
  share(
    sum(students, ({ handedIn }) => handedIn),
    sum(students, ({ work }) => work),
  );

const AWAY_MS = 14 * 24 * 60 * 60_000;

/** For two weeks, or never at all. */
export const isAway = (
  { lastHere }: Pick<ReportStudent, "lastHere">,
  now: Date,
) => !lastHere || lastHere.getTime() < now.getTime() - AWAY_MS;

/** By name, and by roll number for the same name. */
export const byName = (
  a: Pick<ReportStudent, "person">,
  b: Pick<ReportStudent, "person">,
) =>
  a.person.name.localeCompare(b.person.name) ||
  a.person.username.localeCompare(b.person.username);

export const isCalled =
  (search: string) =>
  ({ person }: Pick<ReportStudent, "person">) =>
    [person.name, person.username].some((text) =>
      text.toLowerCase().includes(search.toLowerCase()),
    );

/** `null` is not known. Who was never here was away for the longest time. */
const VALUES: Record<
  StudentSort["by"],
  (student: ReportStudent) => number | null
> = {
  ATTENDANCE: ({ attended, held }) => (held > 0 ? attended / held : null),
  HANDED_IN: ({ handedIn, work }) => (work > 0 ? handedIn / work : null),
  MARKS: ({ points }) => points,
  LAST_HERE: ({ lastHere }) => lastHere?.getTime() ?? -Infinity,
};

/** By name, or by one number. Who has none stands at the end both ways. */
export function inOrder<T extends ReportStudent>(
  students: readonly T[],
  sort: StudentSort | undefined,
): T[] {
  const named = [...students].sort(byName);
  if (!sort) return named;
  const valueOf = VALUES[sort.by];
  const known = named.flatMap((student) => {
    const value = valueOf(student);
    return value === null ? [] : [{ student, value }];
  });
  return [
    ...known
      .sort((a, b) =>
        // Both never here: the subtraction would not be a number.
        a.value === b.value
          ? 0
          : sort.highestFirst
            ? b.value - a.value
            : a.value - b.value,
      )
      .map(({ student }) => student),
    ...named.filter((student) => valueOf(student) === null),
  ];
}
