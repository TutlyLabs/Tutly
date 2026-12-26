"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@tutly/ui/toast";

import { useHeading } from "@/components/shell/heading";
import type { Person } from "@/components/teach/PersonPicker";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { classTitle } from "@tutly/utils/titles";

import { minutesWords, NameRow } from "../reports/NameRow";
import { StepHead, WithSide } from "../reports/Steps";
import { plural } from "../reports/types";
import type { Answers } from "../reports/upload";
import { PeopleSkeleton } from "./AttendanceSkeleton";
import { rowsOf, type OpenName } from "./open-names";
import { hasOpenNames } from "./overview";

const HOME = "/tutor/attendance";
const PAGE = "mx-auto max-w-[73.5rem]";
const FIRST_ROWS = 10;

export default function OpenNames() {
  const overview = api.attendances.overview.useQuery();
  const courseIds = useMemo(
    () =>
      (overview.data?.courses ?? []).filter(hasOpenNames).map(({ id }) => id),
    [overview.data],
  );
  const names = api.useQueries((t) =>
    courseIds.map((courseId) => t.attendances.openNames({ courseId })),
  );
  const contexts = api.useQueries((t) =>
    courseIds.map((courseId) => t.attendances.uploadContext({ courseId })),
  );
  useHeading("Attendance", HOME);

  const queries = [overview, ...names, ...contexts];
  if (queries.some(({ isError, data }) => isError && !data))
    return (
      <LoadError
        className={PAGE}
        onRetry={() => queries.forEach((query) => void query.refetch())}
      />
    );
  if (queries.some(({ data }) => !data))
    return (
      <div className={PAGE}>
        <PeopleSkeleton />
      </div>
    );
  return (
    <Names
      names={courseIds.flatMap((id, index) => rowsOf(id, names[index]!.data!))}
      studentsOf={
        new Map(
          courseIds.map((id, index) => [
            id,
            contexts[index]!.data!.people.filter(({ isStaff }) => !isStaff),
          ]),
        )
      }
    />
  );
}

function Names({
  names,
  studentsOf,
}: {
  names: readonly OpenName[];
  studentsOf: ReadonlyMap<string, readonly Person[]>;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(new Map());
  const [showsAll, setShowsAll] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const placeName = api.attendances.placeName.useMutation({
    onError: () => undefined,
  });
  const utils = api.useUtils();

  const answered = names.filter(({ key }) => answers.has(key));
  const classes = new Set(
    names.flatMap((name) => name.classes.map(({ id }) => id)),
  ).size;

  const save = async () => {
    setIsSaving(true);
    setFailed(null);
    const left = new Map(answers);
    let reason: string | null = null;
    for (const { key, courseId, name, isShared, classes: of } of answered) {
      try {
        await placeName.mutateAsync({
          courseId,
          name,
          username: answers.get(key)!,
          classIds: isShared ? of.map(({ id }) => id) : undefined,
        });
        left.delete(key);
      } catch (error) {
        reason = error instanceof Error ? error.message : "No answer";
      }
    }
    await utils.attendances.invalidate();
    setAnswers(left);
    setIsSaving(false);
    setFailed(reason);
    const saved = answered.length - left.size;
    if (saved > 0) toast.done(`${plural(saved, "name")} saved`);
    if (saved === names.length) router.replace(`${HOME}?tab=done`);
  };

  if (names.length === 0)
    return (
      <div className={PAGE}>
        <p className="text-muted-foreground">No name is open.</p>
      </div>
    );
  return (
    <div className={PAGE}>
      <WithSide
        side={
          <Panel title={plural(names.length, "open name")}>
            <Facts
              items={[
                { name: "In classes", value: classes },
                { name: "Settled now", value: answered.length },
              ]}
            />
            {failed && (
              <p role="alert" className="text-danger text-small mt-2">
                Not everything could be saved: {failed}
              </p>
            )}
            <Button
              className="mt-3.5 w-full"
              disabled={isSaving || answered.length === 0}
              onClick={() => void save()}
            >
              {isSaving
                ? "Saving…"
                : answered.length > 0
                  ? `Save ${plural(answered.length, "name")}`
                  : "Save"}
            </Button>
            <p className="text-muted-foreground mt-3 text-center text-[0.84375rem] leading-normal">
              Their time counts as soon as you save.
            </p>
          </Panel>
        }
      >
        <StepHead title="Who is this?">
          <p className="text-muted-foreground mt-1">
            These people typed a name that is not in the course.
          </p>
        </StepHead>
        <ul className="divide-line divide-y">
          {(showsAll ? names : names.slice(0, FIRST_ROWS)).map(
            ({ key, name, classes: of, courseId, suggestion }) => {
              const minutes = of.map((cls) => cls.minutes);
              return (
                <NameRow
                  key={key}
                  name={name}
                  where={
                    of.length === 1
                      ? `in ${classTitle(of[0]!.title)}`
                      : `in ${of.length} classes`
                  }
                  hint={minutesWords(
                    Math.min(...minutes),
                    Math.max(...minutes),
                  )}
                  students={studentsOf.get(courseId) ?? []}
                  suggestion={suggestion}
                  answer={answers.get(key)}
                  onAnswer={(username) =>
                    setAnswers((now) => {
                      const next = new Map(now);
                      if (username === undefined) next.delete(key);
                      else next.set(key, username);
                      return next;
                    })
                  }
                />
              );
            },
          )}
        </ul>
        {!showsAll && names.length > FIRST_ROWS && (
          <Button
            variant="secondary"
            className="mt-3.5 w-full"
            onClick={() => setShowsAll(true)}
          >
            Show all {names.length}
          </Button>
        )}
      </WithSide>
    </div>
  );
}
