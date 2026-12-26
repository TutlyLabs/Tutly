"use client";

import Link from "next/link";
import { Play } from "lucide-react";

import { changeFocusSettings, useFocusSettings } from "@/lib/focus/settings";
import { useTimer } from "@/lib/focus/use-focus";
import { FOCUS } from "@/lib/planner/hrefs";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { Stepper } from "@tutly/ui/stepper";
import { cn } from "@tutly/utils";

import { AnswerButtons, useSubject } from "./Answer";
import { TimerButton } from "./TimerButton";
import { TimerRing } from "./TimerRing";
import type { Timer } from "@/lib/focus/timer";
import {
  clockFace,
  doneWords,
  questionWords,
  shortName,
  smallWords,
} from "./words";

/** Beside the list of today. On a phone the strip above the tabs has the timer. */
export function RunningPanel() {
  const timer = useTimer();
  return timer && <Running timer={timer} />;
}

function Running({ timer }: { timer: Timer }) {
  const { phase, leftSec, share, session } = timer;
  const { subject, asks } = useSubject(timer);
  return (
    <Panel className="max-md:hidden">
      <div className="flex items-center gap-4">
        <Link
          href={FOCUS}
          className="flex min-w-0 flex-1 items-center gap-4 rounded-lg"
        >
          <TimerRing
            size={76}
            width={7}
            share={share}
            isQuiet={phase !== "RUNS"}
          >
            <b
              className={cn(
                "font-[650] tracking-[-0.01em] tabular-nums",
                leftSec >= 3600 && "text-small",
              )}
            >
              {clockFace(leftSec)}
            </b>
          </TimerRing>
          <span className="min-w-0 leading-[1.35]">
            <b className="line-clamp-2 text-[0.96875rem] font-semibold">
              {shortName(session.title)}
            </b>
            <span className="text-muted-foreground block text-sm">
              {smallWords(timer)}
            </span>
          </span>
        </Link>
        <TimerButton
          phase={phase}
          className={cn(
            "size-10.5 [&_svg]:size-4.25",
            asks ? "bg-track" : "bg-foreground text-background",
          )}
        />
      </div>
      {asks && (
        <div className="border-line mt-4 border-t pt-3.5">
          <p role="status">
            <span className="sr-only">{doneWords(timer)}. </span>
            {questionWords(subject)}
          </p>
          <AnswerButtons subject={subject} className="mt-3 *:flex-1 *:px-2" />
        </div>
      )}
    </Panel>
  );
}

const STEP = 5;

/** While nothing runs: how long, and "Start". What for is asked there. */
export function StartPanel() {
  const timer = useTimer();
  const { minutes } = useFocusSettings();
  if (timer) return null;
  return (
    <Panel title="Focus">
      <div className="flex gap-2">
        <div className="flex-1">
          <Stepper
            value={minutes}
            min={STEP}
            max={120}
            step={STEP}
            unit="min"
            label="How long"
            onChange={(next) => changeFocusSettings({ minutes: next })}
          />
        </div>
        <Button asChild variant="secondary" className="h-10.5">
          <Link href={FOCUS}>
            <Play className="fill-current" />
            Start
          </Link>
        </Button>
      </div>
    </Panel>
  );
}
