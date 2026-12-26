"use client";

import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";

import { ChoiceRow } from "@/components/teach/ChoiceRow";
import { useRefresh } from "@/hooks/use-refresh";
import { plural } from "@/lib/plural";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Rows } from "@tutly/ui/row";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { cn } from "@tutly/utils";

import { PasswordsOnTheWay } from "./passwords/PasswordsOnTheWay";
import { useMakePasswords } from "./passwords/use-make-passwords";
import { PeopleSkeleton } from "./PeopleSkeleton";

type Waiting = RouterOutputs["people"]["cannotSignIn"][number];

const ALL = "all";
const FIRST = 20;

/** Everybody without a password that works for them: all chosen at first. */
export function CannotSignIn() {
  const [courseId, setCourseId] = useState(ALL);
  const { data, isError, isPlaceholderData, refetch } =
    api.people.cannotSignIn.useQuery(
      { courseId: courseId === ALL ? undefined : courseId },
      { placeholderData: keepPreviousData, refetchOnWindowFocus: false },
    );
  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <PeopleSkeleton />
    );
  return (
    <Choose
      key={courseId}
      people={data}
      isOld={isPlaceholderData}
      courseId={courseId}
      onCourse={setCourseId}
    />
  );
}

function Choose({
  people,
  isOld,
  courseId,
  onCourse,
}: {
  people: Waiting[];
  isOld: boolean;
  courseId: string;
  onCourse: (courseId: string) => void;
}) {
  const refresh = useRefresh();
  const { data: courses } = api.staffCourses.list.useQuery();
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set());
  const [all, setAll] = useState(false);
  const making = useMakePasswords();
  const chosen = people.filter(({ person }) => !leftOut.has(person.id));

  if (making.isWorking || making.made.length > 0 || making.error)
    return (
      <PasswordsOnTheWay
        making={making}
        title={plural(making.made.length, "first password")}
        onDone={() => {
          making.reset();
          refresh();
        }}
      />
    );
  return (
    <div
      className={cn(
        "lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:gap-10",
        isOld && "pointer-events-none opacity-60",
      )}
    >
      <div className="min-w-0">
        {people.length === 0 && (
          <p className="text-muted-foreground py-3">
            {courseId === ALL
              ? "Everybody can sign in."
              : "Everybody in this course can sign in."}
          </p>
        )}
        <Rows>
          {people
            .slice(0, all ? undefined : FIRST)
            .map(({ person, hasUnused }) => (
              <ChoiceRow
                key={person.id}
                title={person.name}
                detail={`${person.username}, ${hasUnused ? "first password not used yet" : "no password"}`}
                lead={
                  <PersonAvatar
                    accountId={person.id}
                    src={person.image}
                    size={38}
                  />
                }
                checked={!leftOut.has(person.id)}
                onChange={(on) =>
                  setLeftOut((before) => {
                    const next = new Set(before);
                    if (on) next.delete(person.id);
                    else next.add(person.id);
                    return next;
                  })
                }
              />
            ))}
        </Rows>
        {!all && people.length > FIRST && (
          <Button
            variant="secondary"
            className="mt-3.5 w-full"
            onClick={() => setAll(true)}
          >
            Show all {people.length}
          </Button>
        )}
      </div>
      <aside className="max-lg:mt-8">
        <Panel
          title={
            chosen.length > 0 ? `${chosen.length} chosen` : "Choose people"
          }
          className="lg:sticky lg:top-0"
        >
          <Select value={courseId} onValueChange={onCourse}>
            <SelectTrigger aria-label="Course" className="mt-1 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All courses</SelectItem>
              {courses
                ?.filter(({ isOver }) => !isOver)
                .map(({ id, title }) => (
                  <SelectItem key={id} value={id}>
                    <span className="truncate">{title}</span>
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <p className="text-muted-foreground mt-3 text-[0.90625rem]">
            Everybody chosen gets a new first password. Older ones stop working.
          </p>
          <Button
            className="mt-3 w-full"
            disabled={chosen.length === 0}
            onClick={() =>
              void making.make(chosen.map(({ person }) => person.id))
            }
          >
            {chosen.length === 1
              ? "Make 1 password"
              : `Make ${chosen.length} passwords`}
          </Button>
        </Panel>
      </aside>
    </div>
  );
}
