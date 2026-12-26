import { useState } from "react";
import { Play } from "lucide-react";
import { toast } from "sonner";

import { PanelLink } from "@/components/learn/PanelLink";
import { hasName } from "@/lib/class-names";
import { capital, dayName } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { cn } from "@tutly/utils";
import { classTitle } from "@tutly/utils/titles";

type Present = RouterOutputs["home"]["present"];
type Held = Present["classes"][number];

const attendanceHref = (courseId: string, classId: string) =>
  `/tutor/attendance?courseId=${courseId}&classId=${classId}`;

/** How many of the own students were in the last class. */
export function LastClass({ last }: { last: NonNullable<Present["last"]> }) {
  const { id, course, title, number, heldAt, students, present, early } = last;
  const parts = [
    { name: "Present", count: present, look: "bg-foreground" },
    { name: "Left early", count: early, look: "bg-foreground/45" },
    { name: "Not there", count: students - present - early, look: "bg-track" },
  ];
  return (
    <Panel
      title={
        <PanelLink href={attendanceHref(course.id, id)}>
          {classTitle(title)}
        </PanelLink>
      }
    >
      <p className="text-muted-foreground text-small -mt-1.5">
        {hasName(title) && number && `Class ${number}, `}
        {hasName(title) && number ? dayName(heldAt) : capital(dayName(heldAt))}
      </p>
      <div aria-hidden className="mt-4 flex h-3 gap-0.5">
        {parts
          .filter(({ count }) => count > 0)
          .map(({ name, count, look }) => (
            <span
              key={name}
              style={{ flexGrow: count }}
              className={cn("min-w-1 rounded-[4px]", look)}
            />
          ))}
      </div>
      <dl className="mt-3 flex gap-5">
        {parts.map(({ name, count, look }) => (
          <div key={name} className="flex flex-col-reverse pl-4">
            <dt className="text-muted-foreground text-[0.8125rem]">{name}</dt>
            <dd className="relative text-2xl leading-tight font-semibold tracking-[-0.03em]">
              <span
                aria-hidden
                className={cn(
                  "absolute top-1/2 -left-4 size-2.5 -translate-y-1/2 rounded-[3px]",
                  look,
                )}
              />
              {count}
            </dd>
          </div>
        ))}
      </dl>
      <SendRecording last={last} />
    </Panel>
  );
}

function SendRecording({ last }: { last: NonNullable<Present["last"]> }) {
  const utils = api.useUtils();
  const send = api.attendances.sendRecording.useMutation({
    onSuccess: () => toast.success("Recording sent"),
    onError: () => toast.error("Could not send the recording. Try again."),
    onSettled: () => utils.home.present.invalidate(),
  });
  const { id, hasRecording, canSendTo, recordingSentAt } = last;
  if (hasRecording && canSendTo > 0) {
    return (
      <Button
        variant="secondary"
        className="mt-4 w-full"
        disabled={send.isPending}
        onClick={() => send.mutate({ classId: id })}
      >
        <Play className="fill-current" />
        Send the recording to {canSendTo}
      </Button>
    );
  }
  if (!recordingSentAt) return null;
  return (
    <p className="text-muted-foreground text-small mt-3.5">
      The recording was sent {dayName(recordingSentAt)}.
    </p>
  );
}

const percent = ({ present, students }: Held["group"]) =>
  students === 0 ? 0 : Math.round((present / students) * 100);

/** Fewer points than this between top and bottom would make noise look big. */
const MIN_RANGE = 20;
/** Two labels of 1.2 rem on a height of 6 rem. */
const LABEL_GAP = 20;

function scaleOf(values: number[]) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const pad = Math.max(0, MIN_RANGE - (high - low)) / 2;
  const [bottom, top] = [low - pad, high + pad];
  return (value: number) => ((top - value) / (top - bottom)) * 100;
}

/** The own group in ink, the whole course in grey behind it. */
export function PresentLines({ classes }: { classes: Held[] }) {
  const [pointed, setPointed] = useState<number>();
  const [first, last] = [classes[0], classes.at(-1)];
  if (!first || !last || classes.length < 2) return null;

  const mine = classes.map(({ group }) => percent(group));
  const all = classes.map(({ course }) => percent(course));
  const y = scaleOf([...mine, ...all]);
  const x = (index: number) => (index / (classes.length - 1)) * 100;
  const line = (values: number[]) =>
    values.map((value, index) => `${x(index)},${y(value)}`).join(" ");

  const end = classes.length - 1;
  const ends = [
    { name: "yours", value: mine[end]!, at: y(mine[end]!) },
    { name: "course", value: all[end]!, at: y(all[end]!) },
  ].sort((a, b) => a.at - b.at);
  const [upper, lower] = [ends[0]!, ends[1]!];
  const overlap = Math.max(0, LABEL_GAP - (lower.at - upper.at)) / 2;
  upper.at -= overlap;
  lower.at += overlap;

  const nameOf = (item: Held) =>
    item.number ? `Class ${item.number}` : classTitle(item.title);
  const shown = pointed === undefined ? undefined : classes[pointed];
  return (
    <Panel title={`Present, last ${classes.length} classes`}>
      <div aria-hidden className="relative mt-8 h-24 pr-23">
        <b
          style={{ top: `${y(mine[0]!)}%` }}
          className="absolute left-0 -translate-y-6 text-[0.8125rem] leading-tight font-semibold"
        >
          {mine[0]}%
        </b>
        <div
          className="relative h-full"
          onPointerLeave={() => setPointed(undefined)}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="size-full overflow-visible fill-none stroke-[2.5] [stroke-linecap:round] [stroke-linejoin:round]"
          >
            <polyline
              points={line(all)}
              vectorEffect="non-scaling-stroke"
              className="stroke-foreground/40"
            />
            <polyline
              points={line(mine)}
              vectorEffect="non-scaling-stroke"
              className="stroke-foreground"
            />
          </svg>
          {pointed !== undefined && (
            <span
              className="bg-line absolute inset-y-0 w-px"
              style={{ left: `${x(pointed)}%` }}
            />
          )}
          <div className="absolute -inset-x-3 -inset-y-2 flex">
            {classes.map(({ id }, index) => (
              <span
                key={id}
                className="flex-1"
                onPointerEnter={() => setPointed(index)}
                onPointerDown={() => setPointed(index)}
              />
            ))}
          </div>
        </div>
        {ends.map(({ name, value, at }) => (
          <span
            key={name}
            style={{ top: `${at}%` }}
            className="text-muted-foreground absolute right-0 w-21 -translate-y-1/2 text-[0.8125rem] leading-tight whitespace-nowrap"
          >
            <b className="text-foreground font-semibold">{value}%</b> {name}
          </span>
        ))}
      </div>
      <p
        aria-hidden
        className="text-muted-foreground text-micro mt-3.5 flex justify-between pr-23"
      >
        {shown && pointed !== undefined ? (
          <span className="text-foreground whitespace-nowrap">
            {nameOf(shown)}: {mine[pointed]}% yours, {all[pointed]}% course
          </span>
        ) : (
          <>
            <span>{nameOf(first)}</span>
            <span>{last.number ?? "Newest"}</span>
          </>
        )}
      </p>
      <ul className="sr-only">
        {classes.map((item, index) => (
          <li key={item.id}>
            {nameOf(item)}: {mine[index]}% of your group, {all[index]}% of the
            course
          </li>
        ))}
      </ul>
    </Panel>
  );
}
