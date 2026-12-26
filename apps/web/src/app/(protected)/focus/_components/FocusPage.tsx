"use client";

import { useState } from "react";

import { minuteWords } from "@/components/plan/words";
import { useHeading } from "@/components/shell/heading";
import { choicesOf } from "@/lib/focus/task";
import { doneOn, sumSince } from "@/lib/focus/timer";
import { useTimer } from "@/lib/focus/use-focus";
import { todayOf } from "@/lib/planner/entries";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { useEntries } from "@/lib/planner/use-entries";
import { useNow } from "@/lib/planner/use-now";
import { timeOfDay } from "@/lib/when";
import { Facts, Panel } from "@tutly/ui/panel";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { dayKeyOf, weekKeyOf } from "@tutly/utils/engagement";

import { Beside } from "./Beside";
import { Choose } from "./Choose";
import { Stage } from "./Stage";

/** What was done today, and the sum of the week. Nothing yet, nothing shown. */
function Done({ now }: { now: Date }) {
  const { sessions } = usePlan();
  const done = doneOn(sessions, dayKeyOf(now), now);
  const week = sumSince(sessions, weekKeyOf(now), now);
  if (week.minutes === 0) return null;
  const today = done.reduce((sum, { minutes }) => sum + minutes, 0);
  return (
    <div className="mt-9 grid gap-4 md:grid-cols-[minmax(0,1fr)_19.5rem]">
      <div className="md:pr-6">
        {done.length > 0 && (
          <Section
            title="Today"
            className="mt-0"
            aside={
              <span className="text-muted-foreground text-small">
                {minuteWords(today)}
              </span>
            }
          >
            <Rows>
              {done.map(({ id, title, startedAt, minutes }) => (
                <li
                  key={id}
                  className="grid grid-cols-[1fr_auto] items-center gap-x-4 py-3 md:grid-cols-[7.5rem_1fr_auto]"
                >
                  <time className="text-muted-foreground text-small max-md:row-start-2">
                    {timeOfDay(startedAt)}
                  </time>
                  <span className="min-w-0 md:truncate">{title}</span>
                  <b className="text-small font-semibold max-md:col-start-2 max-md:row-span-2 max-md:row-start-1">
                    {minuteWords(minutes)}
                  </b>
                </li>
              ))}
            </Rows>
          </Section>
        )}
      </div>
      <div>
        <Panel title="This week">
          <Facts
            items={[
              { name: "Focus", value: minuteWords(week.minutes) },
              { name: "Days", value: week.days },
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}

/** The timer, what it runs for, and what was done with it. */
export default function FocusPage() {
  useHeading("Focus", "/dashboard");
  const now = useNow();
  const timer = useTimer();
  const { entries } = useEntries(dayKeyOf(now));
  /** After a break: something other than what comes next. */
  const [isChoosing, setChoosing] = useState(false);
  const { open } = todayOf(entries, now);
  const current = entries.find(({ id }) => id === timer?.session.forId);
  const next = current && !current.doneAt ? current : open[0];
  const showsChoice = !timer || (isChoosing && timer.phase === "READY");
  const beside = showsChoice
    ? undefined
    : timer.phase === "READY"
      ? next
      : current;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <div className="gap-4 md:grid md:grid-cols-[minmax(0,1fr)_19.5rem]">
        {showsChoice ? (
          <Choose
            choices={choicesOf(open, entries)}
            now={now}
            onStart={() => setChoosing(false)}
          />
        ) : (
          <Stage timer={timer} next={next} onOther={() => setChoosing(true)} />
        )}
        <Beside timer={timer} entry={beside} now={now} />
      </div>
      <Done now={now} />
    </div>
  );
}
