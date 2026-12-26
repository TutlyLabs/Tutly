"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import type { OwnCoursePage } from "@/components/own-course/ClassRows";
import { SortableClasses } from "@/components/own-course/SortableClasses";
import { useHeading } from "@/components/shell/heading";
import { ownCourseHref } from "@/lib/own-course/hrefs";
import { readPaste } from "@/lib/own-course/paste";
import { useFoundVideos } from "@/lib/own-course/use-found-videos";
import { api } from "@/trpc/react";
import { Input } from "@tutly/ui/input";
import { LoadError } from "@tutly/ui/empty-state";
import { Section } from "@tutly/ui/section";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";

import { CourseSkeleton } from "../../_components/student/CourseSkeleton";
import { MakePanel } from "./MakePanel";

export default function EditCourse() {
  const courseId = useSearchParams().get("id") ?? "";
  useHeading("Edit course", ownCourseHref(courseId));
  const { data, isError, refetch } = api.ownCourses.get.useQuery(
    { courseId },
    { enabled: courseId !== "" },
  );
  if (data) return <Form course={data} />;
  return isError ? (
    <LoadError onRetry={() => void refetch()} />
  ) : (
    <CourseSkeleton />
  );
}

/** A class there is already, or a link that becomes one. */
interface Row {
  key: string;
  isNew: boolean;
  /** `null` until it is typed or found. */
  title: string | null;
}

function Form({ course }: { course: OwnCoursePage }) {
  const router = useRouter();
  const utils = api.useUtils();
  const [name, setName] = useState(course.title);
  const [perWeek, setPerWeek] = useState(course.perWeek ?? 0);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>(() =>
    course.classes.map(({ id, title }) => ({ key: id, isNew: false, title })),
  );
  const found = useFoundVideos(
    rows.flatMap(({ key, isNew }) => (isNew ? [key] : [])),
  );
  const titleOf = ({ key, title }: Row) => title ?? found.get(key)?.title ?? "";

  const change = api.ownCourses.change.useMutation({
    onSuccess: async () => {
      await utils.ownCourses.invalidate();
      void utils.planner.courseWork.invalidate();
      router.push(ownCourseHref(course.id));
    },
    onError: () => toast.failed("save the course"),
  });
  const done = new Set(
    course.classes.flatMap(({ id, doneAt }) => (doneAt ? [id] : [])),
  );
  const missing = !name.trim()
    ? "It still needs a name"
    : rows.length === 0
      ? "Keep at least one class"
      : null;

  /** Whole links leave the field and stand at the end of the list. */
  const paste = (next: string) => {
    const { videos, others } = readPaste(next);
    const isComplete = /\s$/.test(next) || next.length - text.length > 5;
    if (videos.length === 0 || !isComplete) return setText(next);
    setRows((before) => [
      ...before,
      ...videos
        .filter((link) => !before.some(({ key }) => key === link))
        .map((key) => ({ key, isNew: true, title: null })),
    ]);
    setText(others.join("\n"));
  };

  return (
    <form
      className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
      onSubmit={(event) => {
        event.preventDefault();
        if (missing) return;
        change.mutate({
          courseId: course.id,
          title: name.trim(),
          perWeek: perWeek || null,
          classes: rows.map((row, index) => {
            const title = titleOf(row).trim() || `Class ${index + 1}`;
            return row.isNew
              ? { link: row.key, title }
              : { id: row.key, title };
          }),
        });
      }}
    >
      <div className="flex flex-col gap-6">
        <label className="block">
          <span className="mb-2 block font-semibold">Name</span>
          <Input
            value={name}
            maxLength={200}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <Section
          title="Classes"
          className="mt-0"
          aside={
            <span className="text-muted-foreground text-small">
              {rows.length}
            </span>
          }
        >
          <SortableClasses
            classes={rows.map((row) => ({ key: row.key, title: titleOf(row) }))}
            onMove={(key, index) =>
              setRows((before) => {
                const moved = before.find((row) => row.key === key);
                const others = before.filter((row) => row.key !== key);
                if (moved) others.splice(index, 0, moved);
                return others;
              })
            }
            onRename={(key, title) =>
              setRows((before) =>
                before.map((row) =>
                  row.key === key ? { ...row, title } : row,
                ),
              )
            }
            onRemove={(key) =>
              setRows((before) => before.filter((row) => row.key !== key))
            }
          />
        </Section>
        <label className="block">
          <span className="mb-2 block font-semibold">Add videos</span>
          <Textarea
            value={text}
            rows={2}
            placeholder="Links from YouTube or Drive, one per line"
            onChange={(event) => paste(event.target.value)}
            className="min-h-20 resize-none"
          />
        </label>
      </div>
      <aside className="max-lg:mt-7">
        <MakePanel
          title={name}
          total={rows.length}
          left={rows.filter(({ key }) => !done.has(key)).length}
          perWeek={perWeek}
          onPerWeek={setPerWeek}
          missing={missing}
          isBusy={change.isPending}
          action="Save"
          note={
            rows.filter(({ isNew }) => !isNew).length < course.classes.length
              ? "The notes of a class that is left out go with it."
              : undefined
          }
        />
      </aside>
    </form>
  );
}
