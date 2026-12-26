"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Plus } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { SearchBox } from "@/components/teach/SearchBox";
import { useIsPhone } from "@/hooks/use-is-phone";
import { plural } from "@/lib/plural";
import { saveSheet } from "@/lib/sheet-file";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";

import { CourseTabs, CourseTop } from "../../_components/staff/CourseTop";
import type { CoursePage } from "../../_components/staff/StaffCourse";
import { CourseSkeleton } from "../../_components/student/CourseSkeleton";
import type { Book, BookStudent, Shown } from "./book";
import { averageOf, lacksIn, markText, shownColumns } from "./book";
import { BookList } from "./BookList";
import { BookTable } from "./BookTable";
import { ColumnDialog } from "./ColumnDialog";
import { ColumnsPanel } from "./ColumnsPanel";
import { marksHref } from "./hrefs";

const FIRST_ROWS = 10;

type ListName = "all" | "missing";

export default function MarksPage({ courseId }: { courseId: string }) {
  useHeading("Courses", "/courses");
  const course = api.staffCourses.page.useQuery({ courseId });
  const book = api.marks.book.useQuery({ courseId });
  if (course.data && book.data) {
    return <Marks course={course.data} book={book.data} />;
  }
  return course.isError || book.isError ? (
    <LoadError
      onRetry={() => {
        void course.refetch();
        void book.refetch();
      }}
    />
  ) : (
    <CourseSkeleton />
  );
}

const saveBook = (
  title: string,
  columns: readonly Shown[],
  students: readonly BookStudent[],
) =>
  saveSheet(
    `${title.replace(/[\\/:*?"<>|]/g, "-")}, marks`,
    "Marks",
    [
      [
        "Roll number",
        "Name",
        ...columns.map(({ name, detail, unit }) =>
          detail ? `${name} (${detail})` : unit ? `${name} (${unit})` : name,
        ),
      ],
      ...students.map((student) => [
        student.person.username,
        student.person.name,
        ...columns.map(({ valueOf }) => {
          const value = valueOf(student);
          return typeof value === "number" ? value : markText(value) || null;
        }),
      ]),
    ],
    [16, 28, ...columns.map(() => 16)],
  );

function Marks({ course, book }: { course: CoursePage; book: Book }) {
  const router = useRouter();
  const isPhone = useIsPhone();
  const [list, setList] = useState<ListName>("all");
  const [search, setSearch] = useState("");
  const [showsAll, setShowsAll] = useState(false);
  const [isAdding, setAdding] = useState(false);

  const { id: courseId } = course;
  const { canType, students } = book;
  const columns = shownColumns(book, courseId);
  const missing = students.filter(({ marks }) =>
    book.columns.some(({ id }) => !marks[id]),
  );
  // Nobody is missing any more once the last mark is typed.
  const now = missing.length > 0 ? list : "all";
  const words = search.trim().toLowerCase();
  const found = (now === "missing" ? missing : students).filter(
    ({ person: { name, username } }) =>
      `${name} ${username}`.toLowerCase().includes(words),
  );
  const visible = showsAll ? found : found.slice(0, FIRST_ROWS);
  const isEmpty = students.length === 0 || columns.length === 0;

  const addMarks = () => {
    const open = book.columns.find(({ id }) => lacksIn(book, id).length > 0);
    if (open) router.push(marksHref(courseId, open.id));
    else setAdding(true);
  };
  const save = async () => {
    try {
      await saveBook(course.title, columns, found);
    } catch (error) {
      toast.failed("make the file", error);
    }
  };
  const View = isPhone ? BookList : BookTable;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <CourseTop
        course={course}
        beside={
          !isEmpty && (
            <Button variant="secondary" onClick={() => void save()}>
              <Download />
              Excel
            </Button>
          )
        }
      >
        {!isEmpty && (
          <Button onClick={addMarks}>
            <Plus />
            Add marks
          </Button>
        )}
      </CourseTop>
      <CourseTabs course={course} now="marks" />
      {students.length === 0 ? (
        <EmptyPage
          thing="party"
          title={
            canType ? "Nobody is in this course yet" : "Your group is empty"
          }
          action={
            canType && (
              <Button asChild>
                <Link href={`/courses/manage?id=${courseId}`}>Add people</Link>
              </Button>
            )
          }
        >
          {canType
            ? "The marks begin with the students."
            : "The instructor puts students into it."}
        </EmptyPage>
      ) : columns.length === 0 ? (
        <EmptyPage
          thing="memo"
          title="No marks yet"
          action={
            canType && (
              <Button onClick={() => setAdding(true)}>
                <Plus />
                Add the first column
              </Button>
            )
          }
        >
          {canType
            ? "Add a mid-term, a viva or a project. Type the marks, or paste them from Excel."
            : "They stand here as soon as the first ones are in."}
        </EmptyPage>
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10">
          <div className="min-w-0">
            <div className="mb-3 flex min-h-10.5 flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <TabRow<ListName>
                quiet
                label="Which students"
                value={now}
                onChange={setList}
                tabs={[
                  { name: "all", label: "All", count: students.length },
                  ...(missing.length > 0
                    ? [
                        {
                          name: "missing" as const,
                          label: "Without a mark",
                          count: missing.length,
                        },
                      ]
                    : []),
                ]}
              />
              <SearchBox
                label="Name or roll number"
                value={search}
                onChange={setSearch}
                className="w-full md:w-62.5"
              />
            </div>
            {found.length === 0 ? (
              <p className="text-muted-foreground py-6">
                Nobody here is called “{search.trim()}”.
              </p>
            ) : (
              <View
                courseId={courseId}
                columns={columns}
                students={visible}
                title={plural(found.length, "student")}
                averages={columns.map(({ valueOf }) =>
                  averageOf(found.map(valueOf)),
                )}
              />
            )}
            {visible.length < found.length && (
              <Button
                variant="secondary"
                className="mt-3.5 w-full"
                onClick={() => setShowsAll(true)}
              >
                Show all {found.length}
              </Button>
            )}
          </div>
          <ColumnsPanel
            courseId={courseId}
            book={book}
            onAdd={() => setAdding(true)}
          />
        </div>
      )}
      {isAdding && (
        <ColumnDialog courseId={courseId} onClose={() => setAdding(false)} />
      )}
    </div>
  );
}
