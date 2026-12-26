import { useState } from "react";
import { Building2, ChevronDown } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { groupCourses } from "@/lib/batches";
import type { RouterOutputs } from "@/trpc/react";
import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { focusFirst } from "@tutly/ui/first-focus";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@tutly/ui/sheet";
import { cn } from "@tutly/utils";

type Course = Pick<
  RouterOutputs["staffCourses"]["list"][number],
  "id" | "title" | "image" | "students" | "ownStudents" | "sections"
>;

/** A course, maybe one section of it, or a whole department. */
export type Chosen =
  | { courseId: string; section?: string }
  | { department: string };

/** One button for all of it. */
export function CourseChoice({
  courses,
  departments,
  chosen,
  onChange,
}: {
  courses: Course[];
  /** Only for their head. */
  departments: string[];
  chosen: Chosen;
  onChange: (chosen: Chosen) => void;
}) {
  const isPhone = useIsMobile();
  const [isOpen, setOpen] = useState(false);
  const isOnlyChoice =
    courses.length < 2 &&
    departments.length === 0 &&
    courses.every(({ sections }) => !sections.length);
  if (isOnlyChoice) return null;

  const all = groupCourses(courses).flatMap((group) => group.courses);
  const nameOf = (department: string) =>
    departments.length > 1 ? `All of ${department}` : "Whole department";
  const course = "courseId" in chosen ? chosen : undefined;
  const label =
    "department" in chosen
      ? nameOf(chosen.department)
      : all.find(({ id }) => id === chosen.courseId)?.label;
  const choose = (next: Chosen) => {
    setOpen(false);
    onChange(next);
  };
  const button = (
    <Button variant="secondary" size="sm" className="max-w-72 min-w-0">
      <span className="flex min-w-0">
        <span className="truncate">{label}</span>
        {course?.section && <span>, {course.section}</span>}
      </span>
      <ChevronDown aria-hidden />
    </Button>
  );
  const list = (
    <ul>
      {departments.map((department) => (
        <li key={department}>
          <Line
            isChosen={
              "department" in chosen && chosen.department === department
            }
            onClick={() => choose({ department })}
          >
            <Building2
              className="text-muted-foreground mx-0.5 size-5 shrink-0"
              aria-hidden
            />
            <LineTitle>{nameOf(department)}</LineTitle>
          </Line>
        </li>
      ))}
      {all.map((item) => (
        <CourseLine
          key={item.id}
          course={item}
          chosen={course?.courseId === item.id ? course : undefined}
          onChange={choose}
        />
      ))}
    </ul>
  );

  if (isPhone) {
    return (
      <Sheet open={isOpen} onOpenChange={setOpen}>
        <SheetTrigger asChild>{button}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="rounded-t-dialog max-h-[calc(100dvh-env(safe-area-inset-top)-3.5rem)] gap-0 overflow-y-auto border-0 px-2.5 pt-4.5 pb-[max(1.625rem,env(safe-area-inset-bottom))]"
        >
          <SheetTitle className="text-title px-3 pb-2.5">
            Choose a course
          </SheetTitle>
          <SheetDescription className="sr-only">
            The report then shows only this course, or only one section of it.
          </SheetDescription>
          {list}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Choose a course"
        onOpenAutoFocus={focusFirst}
        className="max-h-[min(30rem,70dvh)] w-88 overflow-y-auto p-2"
      >
        {list}
      </PopoverContent>
    </Popover>
  );
}

function CourseLine({
  course: { id, title, image, students, ownStudents, sections },
  chosen,
  onChange,
}: {
  course: Course;
  /** Only when it is this course. */
  chosen?: { section?: string };
  onChange: (chosen: Chosen) => void;
}) {
  return (
    <li>
      <Line isChosen={!!chosen} onClick={() => onChange({ courseId: id })}>
        <SubjectLogo course={title} image={image} size={24} />
        <LineTitle>{title}</LineTitle>
        <span className="text-muted-foreground text-small">
          {ownStudents ?? students}
          <span className="sr-only"> students</span>
        </span>
      </Line>
      {sections.length > 0 && (
        <div
          role="group"
          aria-label={`Sections of ${title}`}
          className="flex flex-wrap gap-1.5 pt-1.75 pr-3 pb-2.75 pl-12"
        >
          {[undefined, ...sections].map((section) => {
            const isNow = !!chosen && chosen.section === section;
            return (
              <Button
                key={section ?? ""}
                size="sm"
                variant={isNow ? "default" : "secondary"}
                aria-pressed={isNow}
                onClick={() => onChange({ courseId: id, section })}
                className="h-8 min-w-9.5 px-2.75 max-md:h-11 max-md:min-w-11"
              >
                {section ?? "All"}
              </Button>
            );
          })}
        </div>
      )}
    </li>
  );
}

const Line = ({
  isChosen,
  onClick,
  children,
}: {
  isChosen: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    aria-current={isChosen ? "true" : undefined}
    onClick={onClick}
    className={cn(
      "hover:bg-soft flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150",
      isChosen && "bg-soft",
    )}
  >
    {children}
  </button>
);

const LineTitle = ({ children }: { children: React.ReactNode }) => (
  <span className="line-clamp-2 min-w-0 flex-1 text-[0.9375rem] leading-snug font-medium">
    {children}
  </span>
);
