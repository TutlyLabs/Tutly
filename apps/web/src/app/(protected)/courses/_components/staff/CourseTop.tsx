import Link from "next/link";
import { Pencil } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

import { marksHref } from "../../marks/_components/hrefs";
import { reportHref } from "../../../tutor/report/_components/hrefs";
import type { CoursePage } from "./StaffCourse";
import { CourseNumbers } from "./StaffCourses";

/** The head of a course, the same above each of its parts. */
export function CourseTop({
  course,
  beside,
  children,
}: {
  course: CoursePage;
  /** In the place of "Edit". */
  beside?: React.ReactNode;
  /** The one filled button. */
  children?: React.ReactNode;
}) {
  const { id, title, image, canManage } = course;
  return (
    <header className="flex flex-wrap items-center gap-4 md:flex-nowrap">
      <SubjectLogo
        course={title}
        image={image}
        size={56}
        className="self-start max-md:!size-11 md:self-center"
      />
      <div className="min-w-0 flex-1">
        <h1 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.035em] text-balance md:text-[1.625rem]">
          {title}
        </h1>
        <CourseNumbers course={course} />
      </div>
      {canManage && (
        <div className="flex gap-2 max-md:w-full max-md:*:h-11 max-md:*:flex-1">
          {beside ?? (
            <Button asChild variant="secondary">
              <Link href={`/courses/edit?id=${id}`}>
                <Pencil />
                Edit
              </Link>
            </Button>
          )}
          {children}
        </div>
      )}
    </header>
  );
}

export function CourseTabs({
  course: { id, canManage, classes, students, mentors, ownStudents },
  now,
}: {
  course: CoursePage;
  now: "classes" | "people" | "marks";
}) {
  const tabs = [
    {
      name: "classes",
      label: "Classes",
      count: classes,
      href: `/courses/detail?id=${id}`,
    },
    {
      name: "people",
      label: canManage ? "People" : "Your group",
      count: canManage ? students + mentors : ownStudents,
      href: canManage ? `/courses/manage?id=${id}` : reportHref(id, "students"),
    },
    { name: "marks", label: "Marks", href: marksHref(id) },
  ];
  return (
    <nav aria-label="Parts of the course" className="my-5 flex gap-1">
      {tabs.map(({ name, label, count, href }) => (
        <Link
          key={name}
          href={href}
          aria-current={name === now ? "page" : undefined}
          className={cn(
            "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium",
            name === now
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
          {count !== undefined && (
            <span className="font-normal opacity-70">{count}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
