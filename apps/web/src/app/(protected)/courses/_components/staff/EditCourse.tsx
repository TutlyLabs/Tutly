"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, Eye } from "lucide-react";

import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { useHeading } from "@/components/shell/heading";
import { PageError } from "@/components/states/PageError";
import { useRefresh } from "@/hooks/use-refresh";
import { plural } from "@/lib/plural";
import { marksFor, subjectOf } from "@/lib/subject";
import { api } from "@/trpc/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Facts, Panel } from "@tutly/ui/panel";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import { CourseSkeleton } from "../student/CourseSkeleton";
import type { CoursePage } from "./StaffCourse";

export function EditCourse({ courseId }: { courseId: string }) {
  useHeading("Edit course", `/courses/detail?id=${courseId}`);
  const { data, error, refetch } = api.staffCourses.page.useQuery({
    courseId,
  });
  if (!data) {
    return error ? (
      <PageError error={error} onRetry={() => void refetch()} />
    ) : (
      <CourseSkeleton />
    );
  }
  if (!data.canManage) {
    return (
      <EmptyState thing="books" title="This course is not yours">
        Somebody else runs it.
      </EmptyState>
    );
  }
  return <Form course={data} />;
}

function Form({ course }: { course: CoursePage }) {
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const [title, setTitle] = useState(course.title);
  const [image, setImage] = useState(course.image);
  const [department, setDepartment] = useState(course.department ?? "");
  const [semester, setSemester] = useState(String(course.semester ?? ""));
  const [isOpen, setIsOpen] = useState(course.isOpen);
  const [isOver, setIsOver] = useState(course.isOver);
  const update = api.courses.updateCourse.useMutation();
  const setOver = api.staffCourses.setOver.useMutation();
  const isSaving = update.isPending || setOver.isPending;

  const save = async () => {
    try {
      await update.mutateAsync({
        id: course.id,
        title: title.trim(),
        isPublished: isOpen,
        image: image ?? undefined,
        department: department.trim() || null,
        semester: Number(semester) || null,
      });
      if (isOver !== course.isOver) {
        await setOver.mutateAsync({ courseId: course.id, isOver });
      }
      toast.saved("course");
      refresh();
      router.push(`/courses/detail?id=${course.id}`);
    } catch {
      toast.failed("save the course");
    }
  };

  const { students } = course;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (title.trim()) void save();
      }}
      className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
    >
      <div>
        <Label htmlFor={`${id}-title`}>Name</Label>
        <Input
          id={`${id}-title`}
          value={title}
          required
          maxLength={120}
          autoComplete="off"
          onChange={(event) => setTitle(event.currentTarget.value)}
          className="mt-2"
        />
        <Logos title={title} image={image} onChange={setImage} />
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
          <div>
            <Label htmlFor={`${id}-department`}>Department</Label>
            <Input
              id={`${id}-department`}
              value={department}
              maxLength={100}
              list={`${id}-departments`}
              autoComplete="off"
              aria-describedby={`${id}-place`}
              onChange={(event) => setDepartment(event.currentTarget.value)}
              className="mt-2"
            />
            <datalist id={`${id}-departments`}>
              {course.departments.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>
          <div>
            <Label htmlFor={`${id}-semester`}>Semester</Label>
            <Input
              id={`${id}-semester`}
              value={semester}
              inputMode="numeric"
              maxLength={2}
              autoComplete="off"
              onChange={(event) =>
                setSemester(event.currentTarget.value.replace(/\D/g, ""))
              }
              className="mt-2"
            />
          </div>
        </div>
        <p id={`${id}-place`} className="text-muted-foreground text-small mt-2">
          For colleges with departments. Their heads then see all their courses
          together in Reports.
        </p>
        <h2 className="text-section mt-7 mb-1">Students</h2>
        <Rows>
          <Row
            lead={
              <RowMark>
                <Eye aria-hidden />
              </RowMark>
            }
            title={<label htmlFor={`${id}-open`}>Open for students</label>}
            facts={
              students > 0
                ? `${plural(students, "student")} can see classes and assignments`
                : "Students can see classes and assignments"
            }
          >
            <Switch
              id={`${id}-open`}
              checked={isOpen}
              onCheckedChange={setIsOpen}
            />
          </Row>
          <Row
            lead={
              <RowMark>
                <Archive aria-hidden />
              </RowMark>
            }
            title={<label htmlFor={`${id}-over`}>Finished</label>}
            facts="It moves to Older, and everybody can still look at it"
          >
            <Switch
              id={`${id}-over`}
              checked={isOver}
              onCheckedChange={setIsOver}
            />
          </Row>
        </Rows>
      </div>
      <aside className="flex flex-col gap-3 max-lg:mt-7">
        <Panel>
          <Facts
            items={[
              { name: "Classes", value: course.classes },
              { name: "Students", value: students },
              { name: "Assignments", value: course.assignments },
            ]}
          />
          <Button
            type="submit"
            disabled={isSaving || !title.trim()}
            className="mt-3 w-full"
          >
            Save
          </Button>
        </Panel>
        {course.canDelete && <DeleteCourse course={course} />}
      </aside>
    </form>
  );
}

/** Without a choice the name decides. */
function Logos({
  title,
  image,
  onChange,
}: {
  title: string;
  image: string | null;
  onChange: (image: string | null) => void;
}) {
  const marks: { name: string; value: string | null }[] = marksFor(title).map(
    (mark) => ({ name: mark.name, value: mark.image }),
  );
  const named = subjectOf(title).image;
  const fromName = marks.find(({ value }) => value === named);
  // What the name says stands in front only when it is none of the marks.
  const choices = fromName
    ? marks
    : [{ name: "From the name", value: null }, ...marks];
  const chosen =
    choices.find(({ value }) => value === image) ?? fromName ?? choices[0];
  return (
    <fieldset className="mt-5">
      <legend className="text-sm font-medium">Logo</legend>
      <div className="mt-2 flex flex-wrap gap-2.5">
        {choices.map(({ name, value }) => (
          <label key={name} title={name} className="cursor-pointer">
            <input
              type="radio"
              name="logo"
              aria-label={name}
              checked={chosen?.value === value}
              onChange={() => onChange(value)}
              className="peer sr-only"
            />
            <SubjectLogo
              course={value === null ? title : ""}
              image={value}
              size={48}
              className={cn(
                "peer-checked:outline-foreground peer-focus-visible:outline-ring outline-offset-2 peer-checked:outline-2 peer-focus-visible:outline-2",
              )}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function DeleteCourse({ course }: { course: CoursePage }) {
  const router = useRouter();
  const refresh = useRefresh();
  const remove = api.courses.deleteCourse.useMutation({
    onSuccess: () => {
      toast.deleted("course");
      router.push("/courses");
      refresh();
    },
    onError: () => toast.failed("delete the course"),
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" className="text-muted-foreground">
          Delete this course
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {course.title}?</AlertDialogTitle>
          <AlertDialogDescription>
            {plural(course.classes, "class", "classes")} and{" "}
            {plural(course.assignments, "assignment")} go with it, for{" "}
            {plural(course.students, "student")}. This cannot be taken back. To
            keep everything readable, mark the course as finished instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={() => remove.mutate({ id: course.id })}>
            Delete course
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
