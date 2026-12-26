import { useState } from "react";
import Link from "next/link";

import { dayWords } from "@/components/plan/words";
import { GroupRows } from "@/components/track/GroupRows";
import { ItemRow } from "@/components/track/ItemRow";
import { ReadyMadeRows } from "@/components/track/ReadyMadeRows";
import { ShareTracker } from "@/components/track/ShareTracker";
import { MonthPager } from "@/components/track/Squares";
import { countWords, forecastWords, singular } from "@/components/track/words";
import { TRACKERS } from "@/lib/planner/hrefs";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { toggleItem } from "@/lib/planner/tracker-edits";
import type { Tracked } from "@/lib/planner/trackers";
import { forecastOf } from "@/lib/planner/trackers";
import type { TrackerItem } from "@/lib/planner/types";
import { dayMonthWords } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Facts, Panel } from "@tutly/ui/panel";
import { Progress } from "@tutly/ui/progress";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { dayKeyOf, daysBetween } from "@tutly/utils/engagement";

/** Around the next item, some before and some after. */
const BEFORE = 3;
const SHOWN = 7;

/** A list with an end. The page opens where one is. */
export function ListTracker({ tracked, now }: { tracked: Tracked; now: Date }) {
  const { change } = usePlan();
  const today = dayKeyOf(now);
  const { tracker, groups, ticked, next } = tracked;
  const numberOf = new Map(
    tracker.items.map(({ id }, index) => [id, index + 1]),
  );
  const row = (item: TrackerItem) => {
    const tick = ticked.get(item.id);
    return (
      <ItemRow
        key={item.id}
        item={item}
        when={tick ? dayWords(tick.day, now) : null}
        isNext={item.id === next?.id}
        detail={
          groups.length > 1 || tracker.items.length > SHOWN
            ? `${cased(singular(tracker.unit) || "number")} ${numberOf.get(item.id)}`
            : undefined
        }
        onToggle={() => change(toggleItem(tracked, item, new Date()))}
      />
    );
  };
  // Stays where it is while one ticks to the end of it.
  const current =
    groups.find(({ items }) => items.some(({ id }) => id === next?.id)) ??
    groups[0];
  const others = groups.filter((group) => group !== current);
  const open = others.filter(({ items, done }) => done < items.length);
  const done = others.filter(
    ({ items, done: count }) => count === items.length,
  );

  return (
    <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <div className="max-lg:order-2">
        {next === null && (
          <>
            <Finished tracked={tracked} />
            <Section title="Ready-made">
              <ReadyMadeRows most={4} />
            </Section>
          </>
        )}
        {current && next !== null && (
          <CurrentGroup
            key={current.name}
            title={current.name ?? "The list"}
            items={current.items}
            done={current.done}
            nextId={next.id}
          >
            {row}
          </CurrentGroup>
        )}
        {open.length > 0 && (
          <Section title="Next">
            <GroupRows groups={open} showTicks>
              {row}
            </GroupRows>
          </Section>
        )}
        {(done.length > 0 || next === null) && (
          <Section
            title="Done"
            aside={
              <span className="text-muted-foreground text-small">
                {next === null
                  ? tracked.done
                  : done.reduce((sum, { items }) => sum + items.length, 0)}
              </span>
            }
          >
            <GroupRows groups={next === null ? groups : done} showTicks>
              {row}
            </GroupRows>
          </Section>
        )}
      </div>
      <aside className="flex flex-col gap-4 max-lg:contents">
        {next !== null && <ForecastPanel tracked={tracked} now={now} />}
        <Panel className="max-lg:order-3 max-lg:mt-7">
          <MonthPager tracked={tracked} today={today} hasCount />
        </Panel>
      </aside>
    </div>
  );
}

const cased = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function CurrentGroup({
  title,
  items,
  done,
  nextId,
  children,
}: {
  title: string;
  items: readonly TrackerItem[];
  done: number;
  nextId: string;
  children: (item: TrackerItem) => React.ReactNode;
}) {
  const [showsAll, setShowsAll] = useState(false);
  const at = items.findIndex(({ id }) => id === nextId);
  const from = Math.max(0, Math.min(at - BEFORE, items.length - SHOWN));
  const shown = showsAll ? items : items.slice(from, from + SHOWN);
  return (
    <Section
      title={title}
      className="mt-0 max-lg:mt-7"
      aside={
        <span className="text-muted-foreground text-small">
          {done} of {items.length}
        </span>
      }
    >
      <Rows>{shown.map(children)}</Rows>
      {shown.length < items.length && (
        <Button
          variant="secondary"
          className="mt-3 w-full"
          onClick={() => setShowsAll(true)}
        >
          Show all {items.length}
        </Button>
      )}
    </Section>
  );
}

function ForecastPanel({ tracked, now }: { tracked: Tracked; now: Date }) {
  const { tracker, done } = tracked;
  const forecast = forecastOf(tracked, dayKeyOf(now));
  const words = forecast && forecastWords(forecast, tracker);
  return (
    <Panel>
      <p className="text-muted-foreground">
        <b className="text-foreground text-[1.375rem] font-[650] tracking-[-0.03em]">
          {done}
        </b>{" "}
        of {tracker.items.length}
      </p>
      <Progress
        className="mt-2"
        value={done}
        max={tracker.items.length}
        label={tracker.title}
      />
      {words && (
        <>
          <h2 className="mt-4 font-semibold tracking-[-0.015em]">
            {words.title}
          </h2>
          <p className="text-muted-foreground text-small mt-0.5">
            {words.text}
          </p>
        </>
      )}
      {forecast && !forecast.exam && forecast.others.length > 0 && (
        <div className="border-line mt-3 border-t pt-1.5">
          <Facts
            items={forecast.others.map(({ perDay, day }) => ({
              name: `${perDay} a day`,
              value: dayMonthWords(new Date(`${day}T12:00:00+05:30`)),
            }))}
          />
        </div>
      )}
    </Panel>
  );
}

/** Once the large picture, then what comes after it. */
function Finished({ tracked: { tracker, days } }: { tracked: Tracked }) {
  const all = [...days.keys()].sort();
  const [first] = all;
  const last = all[all.length - 1];
  const took = first && last ? daysBetween(first, last) + 1 : 0;
  return (
    <div
      data-slot="panel"
      className="bg-panel rounded-panel flex min-h-75 flex-col items-center justify-center px-5 py-7 text-center max-lg:mt-7"
    >
      <img
        src="/figures/things/party.webp"
        alt=""
        width={112}
        height={112}
        className="size-28"
      />
      <h2 className="text-title mt-4">
        All {countWords(tracker.items.length, tracker.unit)} are done
      </h2>
      {took > 1 && (
        <p className="text-muted-foreground mt-1.5">
          It took {took} days, and you were here on {all.length} of them.
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <ShareTracker
          id={tracker.id}
          title={tracker.title}
          label="Share the list"
        />
        <Button asChild className="max-md:h-11.5">
          <Link href={TRACKERS}>Start the next one</Link>
        </Button>
      </div>
    </div>
  );
}
