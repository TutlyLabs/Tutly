"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { toast } from "@tutly/ui/toast";

import type { Results } from "./results";
import { editTestHref } from "../setup/links";
import { moment } from "../words";
import { beforeRelease } from "./results";

/** Marks first, answers later, and both can be taken back. */
export function ReleasePanel({
  testId,
  results,
  onRead,
  onDone,
}: {
  testId: string;
  results: Results;
  onRead: () => void;
  onDone: () => void;
}) {
  const [now] = useState(() => new Date());
  const { marksShownAt, answersShownAt, unread, isMentor } = results;
  const release = api.papers.release.useMutation({
    onSuccess: (_, { marks, answers }) => {
      toast.done(
        !marks
          ? "The marks are taken back"
          : answers
            ? "Everybody sees the answers"
            : marksShownAt
              ? "The answers are taken back"
              : "Everybody sees the marks",
      );
      onDone();
    },
    onError: (error) => toast.failed("do this", error),
  });
  const set = (marks: boolean, answers: boolean) =>
    release.mutate({ testId, marks, answers });
  const open = beforeRelease(results, now);
  const quiet = {
    variant: "secondary" as const,
    className: "bg-track w-full",
    disabled: release.isPending,
  };
  const main = { className: "w-full", disabled: release.isPending };

  if (marksShownAt)
    return (
      <Panel title="Marks">
        <p className="text-muted-foreground text-[0.90625rem] leading-normal">
          Everybody sees the own marks{answersShownAt && " and the answers"}{" "}
          since {moment(new Date(marksShownAt), now)}.
        </p>
        {!isMentor && (
          <div className="mt-4 grid gap-2">
            {answersShownAt ? (
              <Button {...quiet} onClick={() => set(true, false)}>
                Take the answers back
              </Button>
            ) : (
              <Button {...main} onClick={() => set(true, true)}>
                Show the answers too
              </Button>
            )}
            <Button {...quiet} onClick={() => set(false, false)}>
              Take the marks back
            </Button>
          </div>
        )}
      </Panel>
    );
  return (
    <Panel title="Marks">
      <p className="text-muted-foreground text-[0.90625rem] leading-normal">
        {open
          ? `Only staff see them. ${isMentor ? "They can be released" : "You can release them"} when ${open}.`
          : isMentor
            ? "Everything is read and counted. A teacher of the course releases the marks."
            : "Everything is read and counted. Only staff see the marks until you release them."}
      </p>
      <div className="mt-4 grid gap-2">
        {unread > 0 && (
          <Button className="w-full" onClick={onRead}>
            Read the texts
          </Button>
        )}
        {!isMentor &&
          (open ? (
            <Button {...quiet} disabled>
              Release the marks
            </Button>
          ) : (
            <Button {...main} onClick={() => set(true, false)}>
              Release the marks
            </Button>
          ))}
      </div>
      {!isMentor && !open && (
        <p className="text-muted-foreground text-small mt-3 text-center">
          Everybody gets one notice. You can take them back.
        </p>
      )}
    </Panel>
  );
}

/** Whoever missed the test gets one of their own. */
export function AbsentPanel({
  testId,
  absent,
}: {
  testId: string;
  absent: number;
}) {
  const router = useRouter();
  const utils = api.useUtils();
  const copy = api.papers.copyTest.useMutation({
    onSuccess: ({ id }) => {
      void utils.papers.list.invalidate();
      router.push(editTestHref(id));
    },
    onError: (error) => toast.failed("make this test", error),
  });
  return (
    <Panel
      title={absent === 1 ? "1 was not there" : `${absent} were not there`}
    >
      <p className="text-muted-foreground text-[0.90625rem] leading-normal">
        They can write another day. The questions are taken over, you can change
        them.
      </p>
      <Button
        variant="secondary"
        className="bg-track mt-4 w-full"
        disabled={copy.isPending}
        onClick={() => copy.mutate({ testId, onlyAbsent: true })}
      >
        A test for {absent === 1 ? "this one" : `these ${absent}`}
      </Button>
    </Panel>
  );
}
