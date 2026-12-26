"use client";

import { useRef, useSyncExternalStore } from "react";
import {
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
} from "lucide-react";

import { AnswerButtons, useSubject } from "@/components/focus/Answer";
import { TimerRing } from "@/components/focus/TimerRing";
import { clockFace, doneWords, questionWords } from "@/components/focus/words";
import { titleOf } from "@/components/plan/facts";
import { canHaveSmallWindow, openSmallWindow } from "@/lib/focus/small-window";
import { taskOf } from "@/lib/focus/task";
import type { Timer } from "@/lib/focus/timer";
import { MORE_MINUTES } from "@/lib/focus/timer";
import { useFocusActions } from "@/lib/focus/use-focus";
import type { Entry } from "@/lib/planner/entries";
import { timeOfDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

const never = () => () => undefined;
/** What this browser can do, without a difference to what the server sent. */
const useCan = (check: () => boolean) =>
  useSyncExternalStore(never, check, () => false);

const onFullscreen = (listener: () => void) => {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
};
const useIsWhole = () =>
  useSyncExternalStore(
    onFullscreen,
    () => document.fullscreenElement !== null,
    () => false,
  );

const BUTTONS =
  "flex gap-2 max-md:w-full *:data-[slot=button]:h-11 max-md:*:data-[slot=button]:h-12 max-md:*:data-[slot=button]:flex-1 max-md:*:data-[slot=button]:px-2";

const TOOL =
  "text-muted-foreground hover:text-foreground grid size-9.5 cursor-pointer place-items-center rounded-full [&_svg]:size-4.75";

function Tools({ stage }: { stage: React.RefObject<HTMLElement | null> }) {
  const canFloat = useCan(canHaveSmallWindow);
  const canFill = useCan(() => document.fullscreenEnabled);
  const isWhole = useIsWhole();
  return (
    <div className="absolute top-4 right-4 hidden gap-1 md:flex">
      {canFloat && (
        <button
          type="button"
          aria-label="Small window on top"
          onClick={() => void openSmallWindow()}
          className={TOOL}
        >
          <PictureInPicture2 />
        </button>
      )}
      {canFill && (
        <button
          type="button"
          aria-label={isWhole ? "Leave the whole screen" : "Whole screen"}
          onClick={() =>
            void (isWhole
              ? document.exitFullscreen()
              : stage.current?.requestFullscreen())
          }
          className={TOOL}
        >
          {isWhole ? <Minimize /> : <Maximize />}
        </button>
      )}
    </div>
  );
}

function useStage(timer: Timer, next: Entry | undefined, onOther: () => void) {
  const { pause, goOn, addTime, end, endRest, start } = useFocusActions();
  const { subject, asks } = useSubject(timer);
  const { phase, until } = timer;
  const isPaused = phase === "PAUSED";

  if (phase === "RUNS" || isPaused) {
    return {
      title: subject.title,
      text: subject.of,
      small: until ? `until ${timeOfDay(until)}` : "paused",
      buttons: (
        <>
          <Button variant="secondary" onClick={end}>
            End
          </Button>
          <Button onClick={isPaused ? goOn : pause}>
            {isPaused ? (
              <Play className="fill-current" />
            ) : (
              <Pause className="fill-current" />
            )}
            {isPaused ? "Go on" : "Pause"}
          </Button>
          <Button variant="secondary" onClick={addTime}>
            {MORE_MINUTES} min more
          </Button>
        </>
      ),
    };
  }
  if (asks) {
    return {
      title: doneWords(timer),
      text: questionWords(subject),
      small: phase === "REST" ? "break" : "the break is over",
      buttons: <AnswerButtons subject={subject} className={BUTTONS} />,
    };
  }
  if (phase === "REST") {
    return {
      title: doneWords(timer),
      text: until && `The break runs until ${timeOfDay(until)}.`,
      small: "break",
      buttons: (
        <Button variant="secondary" onClick={endRest}>
          End the break
        </Button>
      ),
    };
  }
  return {
    title: "The break is over",
    text: next ? `Next: ${titleOf(next)}` : null,
    small: "when you like",
    buttons: (
      <>
        <Button variant={next ? "secondary" : "default"} onClick={onOther}>
          Something else
        </Button>
        {next && (
          <Button
            onClick={() =>
              start(
                taskOf(next, titleOf(next)),
                Math.round(timer.session.lengthSec / 60),
              )
            }
          >
            <Play className="fill-current" />
            Start
          </Button>
        )}
      </>
    ),
  };
}

/** The ring, what it is for, and what one can do. */
export function Stage({
  timer,
  next,
  onOther,
}: {
  timer: Timer;
  /** What follows after the break. */
  next: Entry | undefined;
  onOther: () => void;
}) {
  const stage = useRef<HTMLElement>(null);
  const { title, text, small, buttons } = useStage(timer, next, onOther);
  const { leftSec, share, phase } = timer;
  return (
    <section
      ref={stage}
      data-slot="panel"
      aria-label="Timer"
      className="bg-panel rounded-panel relative flex flex-col items-center justify-center px-6 py-8 text-center max-md:rounded-none max-md:bg-transparent max-md:px-0 max-md:pt-2 max-md:pb-0 md:min-h-130 [&:fullscreen]:rounded-none"
    >
      <Tools stage={stage} />
      <TimerRing size={264} width={11} share={share} isQuiet={phase !== "RUNS"}>
        <span role="timer" className="block leading-[1.3]">
          <b className="block text-[1.625rem] font-[650] tracking-[-0.02em] tabular-nums">
            {clockFace(leftSec)}
          </b>
          <span className="text-muted-foreground text-[0.90625rem]">
            {small}
          </span>
        </span>
      </TimerRing>
      <div role="status" className="mt-6.5 max-w-120">
        <h1 className="text-section text-xl leading-[1.3] font-[650] text-balance">
          {title}
        </h1>
        {text && <p className="text-muted-foreground mt-0.5">{text}</p>}
      </div>
      <div className={cn("mt-5.5 justify-center", BUTTONS)}>{buttons}</div>
    </section>
  );
}
