import { ChevronDown } from "lucide-react";

import type { CourseGroup } from "@/lib/batches";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";

import { SubjectLogo } from "./SubjectLogo";

export interface CourseScope {
  id: string;
  title: string;
  /** What stands below the title: students, batches or the instructor. */
  detail: string;
  courseIds: string[];
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

/** Everything that can be looked at together: all courses, a course, a batch. */
export function scopesOf(
  groups: CourseGroup<{ id: string; title: string; students: number }>[],
): CourseScope[] {
  const students = (courses: { students: number }[]) =>
    plural(
      courses.reduce((sum, course) => sum + course.students, 0),
      "student",
    );
  const scopes = groups.flatMap(({ title, courses }) => {
    const single = courses.map((course) => ({
      id: course.id,
      title: course.title,
      detail: students([course]),
      courseIds: [course.id],
    }));
    if (single.length === 1) return single;
    const all =
      single.length === 2 ? "Both batches" : `All ${single.length} batches`;
    return [
      {
        id: `group:${title}`,
        title,
        detail: `${all}, ${students(courses)}`,
        courseIds: courses.map(({ id }) => id),
      },
      ...single,
    ];
  });
  if (groups.length < 2) return scopes;
  const courses = groups.flatMap((group) => group.courses);
  return [
    {
      id: "all",
      title: "All courses",
      detail: `${plural(courses.length, "course")}, ${students(courses)}`,
      courseIds: courses.map(({ id }) => id),
    },
    ...scopes,
  ];
}

/** The course a page is about, on its first line, with actions beside it. */
export function CoursePicker({
  scopes,
  scope,
  onChange,
  children,
}: {
  scopes: CourseScope[];
  scope: CourseScope;
  onChange: (id: string) => void;
  children?: React.ReactNode;
}) {
  const name = (
    <>
      <SubjectLogo course={scope.title} size={40} />
      <span className="min-w-0">
        <span className="block truncate text-[1.03125rem] leading-[1.3] font-semibold tracking-[-0.015em]">
          {scope.title}
        </span>
        <span className="text-muted-foreground block truncate text-[0.84375rem] leading-[1.35]">
          {scope.detail}
        </span>
      </span>
    </>
  );
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3.5 pt-1">
      {scopes.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger className="flex max-w-full min-w-0 cursor-pointer items-center gap-3 rounded-xl text-left">
            {name}
            <ChevronDown
              className="text-muted-foreground size-4.5 shrink-0"
              aria-hidden
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="max-h-[min(26rem,70dvh)] max-w-[min(26rem,calc(100vw-2rem))] overflow-y-auto"
          >
            <DropdownMenuRadioGroup value={scope.id} onValueChange={onChange}>
              {scopes.map(({ id, title, detail }) => (
                <DropdownMenuRadioItem key={id} value={id}>
                  <span className="min-w-0">
                    <span className="block truncate">{title}</span>
                    {detail && (
                      <span className="text-muted-foreground block text-[0.8125rem]">
                        {detail}
                      </span>
                    )}
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <div className="flex max-w-full min-w-0 items-center gap-3">{name}</div>
      )}
      {children}
    </div>
  );
}
