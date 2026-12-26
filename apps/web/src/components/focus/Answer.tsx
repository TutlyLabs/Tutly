"use client";

import { Check } from "lucide-react";

import type { Subject } from "@/lib/focus/task";
import type { Timer } from "@/lib/focus/timer";
import { subjectOf } from "@/lib/focus/task";
import { useFocusActions } from "@/lib/focus/use-focus";
import { tickStep } from "@/lib/planner/edits";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { useEntries } from "@/lib/planner/use-entries";
import { usePlanActions } from "@/components/plan/use-plan-actions";
import { timeOfDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";
import { dayKeyOf } from "@tutly/utils/engagement";

import { doneWords, questionWords } from "./words";

/** What the timer is about, and the question at its end if there is one. */
export function useSubject(timer: Timer) {
  const { entries } = useEntries(dayKeyOf(new Date()));
  const subject = subjectOf(timer.session, entries);
  const isOver = timer.phase === "REST" || timer.phase === "READY";
  return {
    subject,
    asks: isOver && !timer.session.answeredAt && subject.canTick,
  };
}

/** "Not yet", and "Yes, tick it". */
export function AnswerButtons({
  subject: { entry, step },
  className,
}: {
  subject: Subject;
  className?: string;
}) {
  const { answer } = useFocusActions();
  const { change } = usePlan();
  const { toggle } = usePlanActions();
  return (
    <div className={cn("flex gap-2", className)}>
      <Button variant="secondary" onClick={answer}>
        Not yet
      </Button>
      <Button
        onClick={() => {
          answer();
          if (step) change({ todos: [tickStep(step, new Date())] });
          else if (entry) toggle(entry);
        }}
      >
        <Check />
        Yes, tick it
      </Button>
    </div>
  );
}

/** Below the small timer. It covers little and waits for as long as it takes. */
export function AnswerCard({
  timer,
  className,
}: {
  timer: Timer;
  className?: string;
}) {
  const { subject, asks } = useSubject(timer);
  if (!asks) return null;
  const { phase, until } = timer;
  return (
    <section
      aria-label="The time is over"
      className={cn(
        "bg-raised shadow-float rounded-box border-line animate-in fade-in-0 md:slide-in-from-top-1 z-40 border px-5 py-4.5",
        className,
      )}
    >
      <p role="status">
        <b className="text-item block">{doneWords(timer)}</b>
        <span className="text-muted-foreground mt-0.5 block text-[0.90625rem] leading-[1.45]">
          {phase === "REST" && until
            ? `The break runs until ${timeOfDay(until)}. `
            : "The break is over. "}
          {questionWords(subject)}
        </span>
      </p>
      <AnswerButtons subject={subject} className="mt-4 *:flex-1" />
    </section>
  );
}
