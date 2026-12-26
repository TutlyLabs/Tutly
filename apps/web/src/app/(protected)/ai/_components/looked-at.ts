import type { Exchange } from "./history";
import { foundWords } from "./history";

/** The part of a query that can be said in words. */
interface Condition {
  field: string;
  op: string;
  value?: string;
}

interface Query {
  model: string;
  where?: {
    combinator?: string;
    conditions?: Condition[];
    relationConditions?: {
      relation: string;
      mode: string;
      conditions: Condition[];
    }[];
  };
}

const THINGS: Record<string, string> = {
  user: "people",
  course: "courses",
  enrolledUsers: "enrolments",
  class: "classes",
  attachment: "assignments",
  submission: "hand-ins",
  point: "marks",
  attendance: "attendance",
  doubt: "questions",
  response: "answers",
};
const ROLES: Record<string, string> = {
  STUDENT: "students",
  MENTOR: "mentors",
  INSTRUCTOR: "instructors",
  ADMIN: "admins",
};

type Read = Pick<Exchange, "query" | "found" | "total" | "isPartial">;

/**
 * "Looked at the assignments of HTML-CSS-JS, 3 results." Null as soon as one
 * condition cannot be said, because half a truth is worse than nothing.
 */
export function lookedAt(
  { query, ...read }: Read,
  myId: string,
): string | null {
  const what = whatWords(query, myId);
  const count = countWords(read);
  if (what) return `Looked at ${[what, count].filter(Boolean).join(", ")}.`;
  // That it is not everything has to be said in any case.
  if (!read.isPartial) return null;
  return count ? `Looked at ${count}.` : PARTS_ONLY;
}

const PARTS_ONLY = "Long lists in it were cut, so do not count them.";

function countWords({ found, total, isPartial }: Omit<Read, "query">) {
  if (found === null) return "";
  if (total !== null) return `the first ${found} of ${total}`;
  return isPartial ? "" : foundWords(found);
}

function whatWords(query: string | null, myId: string): string | null {
  const parsed = parse(query);
  let things = parsed && THINGS[parsed.model];
  if (!parsed || !things) return null;

  const { model, where = {} } = parsed;
  const { combinator, conditions = [], relationConditions = [] } = where;
  let owner = "of your college";
  const isSaid = (about: string, { field, op, value }: Condition) => {
    if (about === "course" && op === "equals" && field === "createdById") {
      owner = model === "course" ? "" : "of your courses";
      if (model === "course") things = "your courses";
      return value === myId;
    }
    if (about === "course" && field === "title" && value) {
      owner = model === "course" ? `called ${value}` : `of ${value}`;
      return op === "equals" || op === "contains";
    }
    if (about === "user" && field === "role" && op === "equals") {
      things = ROLES[value ?? ""] ?? things;
      return value !== undefined && value in ROLES;
    }
    // An attachment that is no assignment is a file, and nobody asks for those.
    return (
      about === "attachment" &&
      field === "attachmentType" &&
      op === "equals" &&
      value === "ASSIGNMENT"
    );
  };

  const all = [
    ...conditions.map((condition) => ({ about: model, condition })),
    ...relationConditions.flatMap(({ relation, mode, conditions: inside }) =>
      inside.map((condition) => ({
        about: mode === "is" ? relation : "unknown",
        condition,
      })),
    ),
  ];
  const isOne = all.length < 2 || combinator !== "OR";
  if (
    !isOne ||
    !all.every(({ about, condition }) => isSaid(about, condition))
  ) {
    return null;
  }
  const the = things.startsWith("your") ? "" : "the ";
  return [`${the}${things}`, owner].filter(Boolean).join(" ");
}

function parse(query: string | null): Query | null {
  try {
    return query ? (JSON.parse(query) as Query) : null;
  } catch {
    return null;
  }
}
