import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  EllipsisVertical,
  ExternalLink,
  FolderInput,
  Trash2,
} from "lucide-react";

import { ClassMark } from "@/components/learn/ClassMark";
import { classHref } from "@/components/learn/ClassRow";
import { FoldedWeek } from "@/components/learn/FoldedWeek";
import { ClassNeeds, NeedNames } from "@/components/teach/ClassNeeds";
import { areWeeks, toWeeks } from "@/lib/weeks";
import { capital, dayName, timeOfDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Progress } from "@tutly/ui/progress";
import { Rows } from "@tutly/ui/row";
import { classTitle } from "@tutly/utils/titles";

import { NewWorkDialog } from "../../../dashboard/_components/home/NewWorkDialog";
import { DeleteClassDialog } from "./DeleteClassDialog";
import { WeekTitle } from "./WeekTitle";
import type { CoursePage } from "./StaffCourse";

export type StaffClass = CoursePage["classList"][number];

const OPEN_WEEKS = 3;
const CLOSED_WEEKS = 3;
const GRID =
  "grid grid-cols-[2.5rem_minmax(0,1fr)_2.25rem] items-center gap-x-3 gap-y-1.5 md:grid-cols-[2.5rem_minmax(0,1fr)_repeat(3,5.25rem)_2.25rem] md:gap-x-3.5";

export function StaffWeeks({ course }: { course: CoursePage }) {
  const { id: courseId, title, canManage, classList } = course;
  const weeks = useMemo(() => toWeeks(classList), [classList]);
  const [all, setAll] = useState(false);
  const [workFor, setWorkFor] = useState<string>();
  const [toDelete, setToDelete] = useState<StaffClass>();

  const closed = weeks.slice(OPEN_WEEKS);
  const shown =
    all || closed.length <= CLOSED_WEEKS + 1
      ? closed
      : closed.slice(0, CLOSED_WEEKS);
  const row = (item: StaffClass) =>
    canManage ? (
      <ManageRow
        key={item.id}
        courseId={courseId}
        item={item}
        onNewWork={() => setWorkFor(item.id)}
        onDelete={() => setToDelete(item)}
      />
    ) : (
      <GroupRow
        key={item.id}
        courseId={courseId}
        item={item}
        students={course.ownStudents ?? 0}
      />
    );
  return (
    <div>
      {weeks.slice(0, OPEN_WEEKS).map((week, index) => (
        <section key={week.id} className={index > 0 ? "mt-9" : undefined}>
          <div className={canManage ? `${GRID} mb-1` : "mb-1"}>
            <WeekTitle
              week={week}
              canRename={canManage && week.id !== "none"}
              className="col-span-full md:col-span-2"
            />
            {canManage && index === 0 && <NeedNames />}
          </div>
          <Rows>{week.classes.map(row)}</Rows>
        </section>
      ))}
      {shown.length > 0 && (
        <div className="divide-line border-line mt-6 divide-y border-y">
          {shown.map((week) => (
            <FoldedWeek key={week.id} week={week}>
              {canManage && week.id !== "none" && (
                <li className="py-1.5">
                  <WeekTitle week={week} canRename folded />
                </li>
              )}
              {week.classes.map(row)}
            </FoldedWeek>
          ))}
        </div>
      )}
      {shown.length < closed.length && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setAll(true)}
        >
          Show all {weeks.length}
          {areWeeks(weeks) && " weeks"}
        </Button>
      )}
      <NewWorkDialog
        item={classList
          .map((item) => ({ ...item, courseId }))
          .find(({ id }) => id === workFor)}
        classes={classList.map((item) => ({ ...item, courseId }))}
        place={title}
        onClose={() => setWorkFor(undefined)}
      />
      <DeleteClassDialog
        item={toDelete}
        onClose={() => setToDelete(undefined)}
      />
    </div>
  );
}

const whenOf = ({ heldAt, isLive }: StaffClass) => {
  const day = capital(dayName(heldAt));
  return isLive && heldAt > new Date() ? `${day}, ${timeOfDay(heldAt)}` : day;
};

function ManageRow({
  courseId,
  item,
  onNewWork,
  onDelete,
}: {
  courseId: string;
  item: StaffClass;
  onNewWork: () => void;
  onDelete: () => void;
}) {
  const name = classTitle(item.title);
  const isComing = item.heldAt > new Date();
  return (
    <li className={`${GRID} py-3.25`}>
      <ClassMark number={item.number} />
      <div className="min-w-0">
        <Link
          href={classHref(courseId, item.id)}
          className="text-item block truncate underline-offset-4 hover:underline"
        >
          {name}
        </Link>
        <span className="text-muted-foreground text-small block">
          {whenOf(item)}
        </span>
      </div>
      {isComing ? (
        <span className="text-muted-foreground text-small text-center max-md:hidden md:col-span-3">
          Coming up
        </span>
      ) : (
        <ClassNeeds
          item={item}
          courseId={courseId}
          spoken={name}
          onNewWork={onNewWork}
          onlyMissing
        />
      )}
      <div className="col-start-3 row-start-1 md:col-start-6">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`More about ${name}`}
            className="text-muted-foreground hover:bg-soft hover:text-foreground relative grid size-9 cursor-pointer place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-1"
          >
            <EllipsisVertical className="size-4.5" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link href={classHref(courseId, item.id)}>
                <ExternalLink />
                Open and edit
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={`/courses/move?id=${courseId}&classId=${item.id}`}>
                <FolderInput />
                Move to another week
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onDelete}>
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

function GroupRow({
  courseId,
  item,
  students,
}: {
  courseId: string;
  item: StaffClass;
  students: number;
}) {
  const name = classTitle(item.title);
  return (
    <li>
      <Link
        href={classHref(courseId, item.id)}
        className="group flex items-center gap-3 rounded-lg py-3.25 md:gap-3.5"
      >
        <ClassMark number={item.number} />
        <span className="min-w-0 flex-1">
          <span className="text-item block truncate underline-offset-4 group-hover:underline">
            {name}
          </span>
          <span className="text-muted-foreground text-small block">
            {whenOf(item)}
          </span>
        </span>
        {item.present !== null && students > 0 && (
          <span className="w-23 shrink-0 md:w-38">
            <span className="text-muted-foreground mb-1.75 block text-[0.84375rem] leading-tight">
              <b className="text-foreground text-[0.9375rem] font-semibold">
                {item.present}
              </b>{" "}
              of {students} came
            </span>
            <Progress
              value={item.present}
              max={students}
              label={`Your students in ${name}`}
            />
          </span>
        )}
        <ChevronRight
          className="text-muted-foreground size-4.5 shrink-0 max-md:hidden"
          aria-hidden
        />
      </Link>
    </li>
  );
}
