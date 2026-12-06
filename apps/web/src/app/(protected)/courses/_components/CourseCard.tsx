"use client";

import { useState } from "react";
import { BookOpen, CalendarDays, Pencil, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import Image from "next/image";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";

import CourseFormModal from "./CourseFormModal";

export default function CourseCard({ course, currentUser }: any) {
  const router = useRouter();
  const [openModal, setOpenModal] = useState(false);

  const isExpired = (() => {
    if (!course.endDate) return false;
    const endDate = new Date(course.endDate as string);
    const currentDate = new Date();
    return currentDate > endDate;
  })();

  const goToCourse = () =>
    isExpired
      ? router.push("/courses")
      : router.push(`/courses/detail?id=${course.id}`);

  const isInstructor =
    currentUser.role === "INSTRUCTOR" && !currentUser.isAdmin;

  const classCount = course._count?.classes ?? 0;
  const endDateLabel = course.endDate
    ? new Date(course.endDate as string).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <Card className="hover:border-foreground/20 flex h-full flex-col overflow-hidden transition-[border-color,box-shadow] hover:shadow-sm">
      <button
        type="button"
        onClick={goToCourse}
        className="bg-muted relative aspect-video w-full cursor-pointer overflow-hidden text-left"
        aria-label={`Open ${course.title}`}
      >
        <Image
          src={course.image || "/new-course-placeholder.jpg"}
          alt={course.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          className="aspect-video object-cover"
        />
      </button>

      <div className="flex flex-1 flex-col gap-3 border-t p-4">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={goToCourse}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <h2 className="text-foreground line-clamp-2 text-sm font-semibold">
              {course.title}
            </h2>
          </button>

          {isInstructor && (
            <div className="-mt-1.5 -mr-2 flex shrink-0 items-center">
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Manage students"
                onClick={() => router.push(`/courses/manage?id=${course.id}`)}
              >
                <UsersRound />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Edit course"
                onClick={() => setOpenModal(true)}
              >
                <Pencil />
              </Button>
              <CourseFormModal
                open={openModal}
                onOpenChange={setOpenModal}
                mode="edit"
                defaultValues={{
                  id: course.id,
                  title: course.title,
                  isPublished: course.isPublished,
                  image: course.image,
                }}
              />
            </div>
          )}
        </div>

        <div className="text-muted-foreground mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
          <Badge variant="secondary" className="tabular-nums">
            <BookOpen />
            {classCount} {classCount === 1 ? "class" : "classes"}
          </Badge>
          {!course.isPublished && currentUser?.role === "INSTRUCTOR" && (
            <Badge variant="warning">Draft</Badge>
          )}
          {isExpired && <Badge variant="danger">Expired</Badge>}
          {endDateLabel && !isExpired && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <CalendarDays className="size-3.5" />
              Ends {endDateLabel}
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}
