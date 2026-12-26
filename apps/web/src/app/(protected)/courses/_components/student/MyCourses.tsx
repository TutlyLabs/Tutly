"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { OwnCourses } from "@/components/own-course/OwnCourses";
import { classesWords } from "@/lib/own-course/words";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { LoadError } from "@tutly/ui/empty-state";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import { CourseSkeleton } from "./CourseSkeleton";
import { StudentCourse } from "./StudentCourse";

type Course = RouterOutputs["courses"]["getEnrolledCourses"][number];

/** The courses of a student: those of the college first, own ones below. */
export default function MyCourses() {
  const college = api.courses.getEnrolledCourses.useQuery();
  const own = api.ownCourses.list.useQuery();
  if (college.isError)
    return <LoadError onRetry={() => void college.refetch()} />;
  if (!college.data || own.isLoading) return <CourseSkeleton />;

  const [only, second] = college.data;
  const ownCourses = own.data ?? [];
  // With one course there is nothing to choose from.
  if (only && !second && ownCourses.length === 0)
    return (
      <>
        <StudentCourse courseId={only.id} single />
        <div className="mx-auto max-w-[73.5rem]">
          <OwnCourses courses={[]} className="mt-12" />
        </div>
      </>
    );
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <h1 className="text-title mb-3 md:sr-only">Courses</h1>
      {college.data.length > 0 && (
        <Section title="From your college" className="mt-0">
          <Rows>
            {college.data.map((course) => (
              <CollegeRow key={course.id} course={course} />
            ))}
          </Rows>
        </Section>
      )}
      <OwnCourses
        courses={ownCourses}
        className={college.data.length > 0 ? undefined : "mt-0"}
      />
    </div>
  );
}

const CollegeRow = ({
  course: { id, title, image, createdBy, _count },
}: {
  course: Course;
}) => (
  <Row
    className="relative"
    lead={<SubjectLogo course={title} image={image} size={44} />}
    title={
      <Link
        href={`/courses/detail?id=${id}`}
        className="after:absolute after:inset-0 after:rounded-xl"
      >
        {title}
      </Link>
    }
    facts={[createdBy.name, classesWords(_count.classes)]}
  >
    <ChevronRight
      className="text-muted-foreground size-4.5 shrink-0"
      aria-hidden
    />
  </Row>
);
