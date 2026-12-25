"use client";

import Link from "next/link";

import { indexFromId } from "@/lib/photos";
import { dayName } from "@/lib/when";

import { Parts } from "@tutly/ui/parts";

import { CoursePhoto, useCoursePhoto } from "./CoursePhoto";
import { SubjectLogo } from "./SubjectLogo";

export interface ClassCardProps {
  id: string;
  title: string;
  date: Date;
  course: { id: string; title: string };
}

export function ClassCard({ id, title, date, course }: ClassCardProps) {
  const { photo, onError } = useCoursePhoto(course.title, indexFromId(id));
  const when = dayName(date);
  return (
    <Link
      href={`/courses/class?id=${course.id}&classId=${id}`}
      className="group block min-w-0 rounded-xl"
    >
      <span className="bg-panel rounded-item relative grid aspect-video place-items-center overflow-hidden">
        {photo ? (
          <>
            <CoursePhoto
              photo={photo}
              onError={onError}
              sizes="(max-width: 767px) 262px, 400px"
              className="absolute inset-0 size-full object-cover"
            />
            <SubjectLogo
              course={course.title}
              size={36}
              onPhoto
              className="absolute bottom-2.5 left-2.5"
            />
          </>
        ) : (
          <SubjectLogo
            course={course.title}
            size={64}
            className="dark:bg-logo-tile bg-transparent"
          />
        )}
      </span>
      <span className="text-item mt-2.5 line-clamp-2 underline-offset-4 group-hover:underline">
        {title}
      </span>
      <Parts className="text-muted-foreground text-small mt-0.5">
        {course.title}
        {when.charAt(0).toUpperCase() + when.slice(1)}
      </Parts>
    </Link>
  );
}
