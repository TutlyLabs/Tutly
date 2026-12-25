"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toast } from "sonner";

import { useHeading } from "@/components/shell/heading";
import { useRefresh } from "@/hooks/use-refresh";
import { groupCourses } from "@/lib/batches";
import { nextWeekTitle, toWeeks } from "@/lib/weeks";
import { capital, dayName } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Panel } from "@tutly/ui/panel";
import { Rows } from "@tutly/ui/row";
import { Section, SectionAction } from "@tutly/ui/section";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Switch } from "@tutly/ui/switch";
import { cn } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

import { CourseSkeleton } from "../student/CourseSkeleton";
import type { CoursePage } from "./StaffCourse";

const FIRST_WEEKS = 3;
const NEW = "new";

export function MoveClasses({
  courseId,
  first,
}: {
  courseId: string;
  /** Chosen from the start. */
  first: string | null;
}) {
  useHeading("Move classes", `/courses/detail?id=${courseId}`);
  const { data, isError, refetch } = api.staffCourses.page.useQuery({
    courseId,
  });
  if (!data) {
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <CourseSkeleton />
    );
  }
  if (!data.canManage || data.classList.length === 0) {
    return (
      <EmptyState thing="calendar" title="Nothing to move">
        This course has no classes that you can move.
      </EmptyState>
    );
  }
  return <Choose course={data} first={first} />;
}

function Choose({
  course: { id: courseId, classList },
  first,
}: {
  course: CoursePage;
  first: string | null;
}) {
  const weeks = useMemo(() => toWeeks(classList), [classList]);
  const [chosen, setChosen] = useState(
    () => new Set(classList.some(({ id }) => id === first) ? [first!] : []),
  );
  const [all, setAll] = useState(false);
  const set = (ids: string[], on: boolean) =>
    setChosen((before) => {
      const next = new Set(before);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  return (
    <div className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <div>
        {weeks
          .slice(0, all ? undefined : FIRST_WEEKS)
          .map(({ id, title, classes }, index) => {
            const ids = classes.map((item) => item.id);
            const allChosen = ids.every((item) => chosen.has(item));
            return (
              <Section
                key={id}
                title={title}
                className={index === 0 ? "mt-0" : undefined}
                aside={
                  <SectionAction
                    aria-label={`${allChosen ? "Choose none" : "Choose all"} of ${title}`}
                    onClick={() => set(ids, !allChosen)}
                  >
                    {allChosen ? "Choose none" : "Choose all"}
                  </SectionAction>
                }
              >
                <Rows>
                  {classes.map((item) => (
                    <ChoiceRow
                      key={item.id}
                      title={classTitle(item.title)}
                      day={capital(dayName(item.heldAt))}
                      checked={chosen.has(item.id)}
                      onChange={(on) => set([item.id], on)}
                    />
                  ))}
                </Rows>
              </Section>
            );
          })}
        {!all && weeks.length > FIRST_WEEKS && (
          <Button
            variant="secondary"
            className="mt-3.5 w-full"
            onClick={() => setAll(true)}
          >
            Show all {classList.length}
          </Button>
        )}
      </div>
      <Target courseId={courseId} weeks={weeks} chosen={[...chosen]} />
    </div>
  );
}

function ChoiceRow({
  title,
  day,
  checked,
  onChange,
}: {
  title: string;
  day: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <li>
      <label className="flex cursor-pointer items-center gap-3.5 rounded-lg py-3.25">
        <span className="grid size-10 shrink-0 place-items-center">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => onChange(event.currentTarget.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className={cn(
              "peer-focus-visible:outline-ring grid size-6 place-items-center rounded-full outline-offset-2 transition-colors duration-150 peer-focus-visible:outline-2",
              checked
                ? "bg-primary text-primary-foreground"
                : "inset-ring-input inset-ring-[1.5px]",
            )}
          >
            {checked && <Check className="size-3.5 stroke-3" />}
          </span>
        </span>
        <span className="min-w-0">
          <span className="text-item block truncate">{title}</span>
          <span className="text-muted-foreground text-small block">{day}</span>
        </span>
      </label>
    </li>
  );
}

function Target({
  courseId,
  weeks,
  chosen,
}: {
  courseId: string;
  weeks: { id: string; title: string }[];
  chosen: string[];
}) {
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const { data: courses } = api.staffCourses.list.useQuery();
  const batches =
    groupCourses(courses ?? []).find((group) =>
      group.courses.some((course) => course.id === courseId),
    )?.courses ?? [];
  const others = batches.filter((course) => course.id !== courseId);
  const suggestion = nextWeekTitle(weeks);
  const folders = weeks.filter((week) => week.id !== "none");

  const [week, setWeek] = useState(NEW);
  const [title, setTitle] = useState(suggestion ?? "");
  const [together, setTogether] = useState(true);
  const move = api.staffCourses.moveClasses.useMutation({
    onSuccess: ({ moved }) => {
      toast.success(moved === 1 ? "1 class moved" : `${moved} classes moved`);
      refresh();
      router.push(`/courses/detail?id=${courseId}`);
    },
    onError: () => toast.error("Could not move the classes. Try again."),
  });
  const isReady = chosen.length > 0 && (week !== NEW || title.trim() !== "");
  return (
    <Panel
      title={chosen.length > 0 ? `${chosen.length} chosen` : "Choose classes"}
      className="self-start max-lg:mt-7 lg:sticky lg:top-0"
    >
      <div className="grid gap-2.5">
        <label htmlFor={id} className="text-muted-foreground text-[0.90625rem]">
          Move to
        </label>
        <Select value={week} onValueChange={setWeek}>
          <SelectTrigger id={id} className="bg-raised w-full border-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NEW}>
              {suggestion ? `${suggestion}, new` : "A new week"}
            </SelectItem>
            {folders.map((folder) => (
              <SelectItem key={folder.id} value={folder.id}>
                {folder.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {week === NEW && (
          <Input
            aria-label="Name of the new week"
            value={title}
            maxLength={100}
            onChange={(event) => setTitle(event.currentTarget.value)}
            className="bg-raised border-0"
          />
        )}
        {others.length > 0 && (
          <div className="flex min-h-11 items-center justify-between gap-3">
            <label
              htmlFor={`${id}-also`}
              className="flex-1 cursor-pointer py-2 text-[0.90625rem] font-semibold"
            >
              Also in {others.map(({ label }) => label).join(", ")}
            </label>
            <Switch
              id={`${id}-also`}
              checked={together}
              onCheckedChange={setTogether}
            />
          </div>
        )}
        <Button
          disabled={!isReady || move.isPending}
          onClick={() =>
            move.mutate({
              courseId,
              classIds: chosen,
              to: week === NEW ? { title } : { folderId: week },
              alsoIn: together ? others.map((course) => course.id) : [],
            })
          }
        >
          {chosen.length > 0 ? `Move ${chosen.length}` : "Move"}
        </Button>
        <p className="text-muted-foreground text-small text-center">
          Inside a week the date decides the order.
        </p>
      </div>
    </Panel>
  );
}
