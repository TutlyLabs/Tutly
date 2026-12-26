"use client";

import { useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { toast } from "@tutly/ui/toast";

import { ClassMark } from "@/components/learn/ClassMark";
import { useHeading } from "@/components/shell/heading";
import { PageError } from "@/components/states/PageError";
import { groupCourses } from "@/lib/batches";
import { hasName, namedTogether } from "@/lib/class-names";
import { capital, dayName } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Rows } from "@tutly/ui/row";
import { Switch } from "@tutly/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";

import { NameField } from "./NameField";
import { NamesSkeleton } from "./NamesSkeleton";

type Teaching = RouterOutputs["home"]["teaching"];
type TaughtClass = Teaching["classes"][number];

const FIRST = 12;

export function ClassNames({ courseId }: { courseId: string }) {
  useHeading("Class names", "/dashboard");
  const { data, error, refetch } = api.home.teaching.useQuery();
  const groups = useMemo(() => groupCourses(data?.courses ?? []), [data]);
  if (!data) {
    return error ? (
      <PageError error={error} onRetry={() => void refetch()} />
    ) : (
      <NamesSkeleton />
    );
  }
  const group = groups.find(({ courses }) =>
    courses.some(({ id }) => id === courseId),
  );
  if (!group) {
    return (
      <div className="mx-auto max-w-[73.5rem]">
        <EmptyState thing="books" title="This course is not here">
          It may have ended, or somebody else runs it.
        </EmptyState>
      </div>
    );
  }
  return (
    <Names
      key={courseId}
      courseId={courseId}
      classes={data.classes}
      batches={group.courses}
      courses={groups.flatMap(({ courses }) => courses)}
    />
  );
}

interface Batch {
  id: string;
  title: string;
  label: string;
}

function Names({
  courseId,
  classes,
  batches,
  courses,
}: {
  courseId: string;
  classes: TaughtClass[];
  batches: Batch[];
  courses: Batch[];
}) {
  const own = classes.filter((item) => item.courseId === courseId);
  const others = batches.filter(({ id }) => id !== courseId);
  const [together, setTogether] = useState(true);
  // A class stays in its list when it gets a name, so that nothing jumps.
  const [unnamed] = useState(
    () => new Set(own.filter((c) => !hasName(c.title)).map(({ id }) => id)),
  );
  const rename = useRename();
  const save = (item: TaughtClass, title: string) =>
    rename(
      namedTogether(item, classes, together ? others.map(({ id }) => id) : []),
      title,
    );

  const named = own.filter(({ title }) => hasName(title)).length;
  const lists = [
    {
      value: "unnamed",
      label: "No name",
      count: own.length - named,
      items: own.filter(({ id }) => unnamed.has(id)),
    },
    {
      value: "named",
      label: "Named",
      count: named,
      items: own.filter(({ id }) => !unnamed.has(id)),
    },
  ];
  return (
    <Tabs
      defaultValue={unnamed.size > 0 ? "unnamed" : "named"}
      className="mx-auto max-w-[73.5rem]"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <TabsList>
          {lists.map(({ value, label, count }) => (
            <TabsTrigger key={value} value={value} className="gap-1.5">
              {label}
              <span className="font-normal opacity-70">{count}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        <CourseMenu courseId={courseId} courses={courses} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:grid-rows-[auto_1fr]">
        {others.length > 0 && (
          <OtherBatches
            others={others}
            together={together}
            onChange={setTogether}
          />
        )}
        <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {lists.map(({ value, items }) => (
            <TabsContent key={value} value={value} className="mt-0">
              {items.length > 0 ? (
                <NameList items={items} onSave={save} />
              ) : (
                <NoClasses allNamed={value === "unnamed" && own.length > 0} />
              )}
            </TabsContent>
          ))}
        </div>
        {own.length > 0 && (
          <Panel
            title="Your progress"
            className="lg:col-start-2 lg:row-start-1"
          >
            <Progress
              value={named}
              max={own.length}
              label="Classes with a name"
            />
            <p className="text-muted-foreground mt-2.5 text-[0.90625rem]">
              {named} of {own.length} classes have a name
            </p>
          </Panel>
        )}
      </div>
    </Tabs>
  );
}

/** Shows new names at once, and takes back those that were not saved. */
function useRename() {
  const utils = api.useUtils();
  const { mutateAsync } = api.classes.renameClasses.useMutation({
    onError: () => toast.failed("save the name"),
  });
  const show = (titles: Map<string, string>) =>
    utils.home.teaching.setData(
      undefined,
      (data) =>
        data && {
          ...data,
          classes: data.classes.map((item) => ({
            ...item,
            title: titles.get(item.id) ?? item.title,
          })),
        },
    );
  return async (items: TaughtClass[], title: string) => {
    await utils.home.teaching.cancel();
    show(new Map(items.map(({ id }) => [id, title])));
    await Promise.all(
      items.map((item) =>
        mutateAsync({
          courseId: item.courseId,
          names: [{ classId: item.id, title }],
        }).catch(() => show(new Map([[item.id, item.title]]))),
      ),
    );
    void utils.classes.invalidate();
    void utils.courses.invalidate();
  };
}

function NameList({
  items,
  onSave,
}: {
  items: TaughtClass[];
  onSave: (item: TaughtClass, title: string) => void;
}) {
  const [all, setAll] = useState(items.length <= FIRST + 2);
  const list = useRef<HTMLDivElement>(null);
  const goTo = (index: number) => {
    if (index >= FIRST && !all) flushSync(() => setAll(true));
    const next = list.current?.querySelectorAll("input")[index];
    if (next) next.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
  };
  return (
    <div ref={list}>
      <Rows>
        {items.slice(0, all ? undefined : FIRST).map((item, index) => {
          const day = dayName(item.heldAt);
          return (
            <li
              key={item.id}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-3.5 gap-y-1.5 py-2.25 md:grid-cols-[2.5rem_7.25rem_minmax(0,1fr)]"
            >
              <ClassMark number={item.number} />
              <span className="text-muted-foreground text-small">
                {capital(day)}
              </span>
              <NameField
                name={hasName(item.title) ? item.title : ""}
                label={`Name of ${item.number ? `class ${item.number}` : "the class"}, ${day}`}
                onSave={(title) => onSave(item, title)}
                onNext={() => goTo(index + 1)}
              />
            </li>
          );
        })}
      </Rows>
      {!all && (
        <Button
          variant="secondary"
          className="mt-3.5 w-full"
          onClick={() => setAll(true)}
        >
          Show all {items.length}
        </Button>
      )}
    </div>
  );
}

function NoClasses({ allNamed }: { allNamed: boolean }) {
  return allNamed ? (
    <EmptyState thing="party" title="Every class has a name">
      Students find a class by what it was about.
    </EmptyState>
  ) : (
    <EmptyState thing="memo" title="Nothing here yet">
      Classes with a name of their own show up here.
    </EmptyState>
  );
}

function OtherBatches({
  others,
  together,
  onChange,
}: {
  others: Batch[];
  together: boolean;
  onChange: (together: boolean) => void;
}) {
  const id = useId();
  return (
    <Panel
      title={others.map(({ label }) => label).join(", ")}
      className="self-start lg:col-start-2 lg:row-start-2"
    >
      <p className="text-muted-foreground text-[0.90625rem]">
        Same number, same name.
      </p>
      <div className="mt-1 flex min-h-11 items-center justify-between gap-3">
        <label
          htmlFor={id}
          className="flex-1 cursor-pointer py-2 text-[0.90625rem] font-semibold"
        >
          {others.length === 1
            ? "Name both batches"
            : `Name all ${others.length + 1} batches`}
        </label>
        <Switch id={id} checked={together} onCheckedChange={onChange} />
      </div>
    </Panel>
  );
}

function CourseMenu({
  courseId,
  courses,
}: {
  courseId: string;
  courses: Batch[];
}) {
  const router = useRouter();
  if (courses.length < 2) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" className="max-w-full min-w-0">
          <span className="truncate">
            {courses.find(({ id }) => id === courseId)?.label}
          </span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-[min(26rem,70dvh)] max-w-[min(26rem,calc(100vw-2rem))] overflow-y-auto"
      >
        <DropdownMenuRadioGroup
          value={courseId}
          onValueChange={(id) => router.replace(`/courses/names?id=${id}`)}
        >
          {courses.map(({ id, title }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              <span className="truncate">{title}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
