"use client";

import { useState } from "react";

import { instantOf } from "@/components/plan/words";
import { useNow } from "@/lib/planner/use-now";
import type { Group } from "@/lib/planner/trackers";
import { finishDay } from "@/lib/planner/trackers";
import type { SharedTracker, TrackerItem } from "@/lib/planner/types";
import { dayMonthWords } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Stepper } from "@tutly/ui/stepper";
import { addDays, dayKeyOf } from "@tutly/utils/engagement";

import { GroupRows } from "./GroupRows";
import { ItemRow } from "./ItemRow";
import { TrackerHead } from "./TrackerHead";
import { countWords, sizeWords } from "./words";

const SHOWN = 5;

function groupsOf(items: readonly TrackerItem[]): Group[] {
  const groups = new Map<string | null, Group>();
  for (const item of items) {
    const group = groups.get(item.group) ?? {
      name: item.group,
      items: [],
      done: 0,
    };
    group.items.push(item);
    groups.set(item.group, group);
  }
  return [...groups.values()];
}

const row = (item: TrackerItem) => (
  <ItemRow key={item.id} item={item} when={null} />
);

/** The list of somebody else at zero, with one button to use it too. */
export function SharedList({
  list,
  note,
  onUse,
}: {
  list: SharedTracker;
  /** Below the button: what happens then. */
  note: string;
  onUse: (perDay: number | null) => void;
}) {
  const [showsAll, setShowsAll] = useState(false);
  const { title, icon, kind, unit, items, sharedBy } = list;
  const [first, ...then] = groupsOf(items);
  const shown = showsAll ? first?.items : first?.items.slice(0, SHOWN);
  return (
    <div className="mx-auto max-w-[73.5rem] max-lg:pb-48">
      <TrackerHead
        icon={icon}
        title={title}
        facts={[
          kind === "LIST"
            ? sizeWords(list)
            : kind === "AMOUNT"
              ? `${list.perDay} ${unit} a day`
              : "Every day",
          `Shared by ${sharedBy}`,
        ]}
      />
      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          {first && shown && (
            <Section
              title={first.name ?? "The list"}
              className="mt-0"
              aside={
                <span className="text-muted-foreground text-small">
                  {countWords(first.items.length, unit || "items")}
                </span>
              }
            >
              <Rows>{shown.map(row)}</Rows>
              {shown.length < first.items.length && (
                <Button
                  variant="secondary"
                  className="mt-3 w-full"
                  onClick={() => setShowsAll(true)}
                >
                  Show all {first.items.length}
                </Button>
              )}
            </Section>
          )}
          {then.length > 0 && (
            <Section title="Then">
              <GroupRows groups={then}>{row}</GroupRows>
            </Section>
          )}
          {!first && (
            <p className="text-muted-foreground">
              {kind === "AMOUNT"
                ? "A little every day. You choose how much, and see your own days."
                : "Yes or no, every day. You see your own days."}
            </p>
          )}
        </div>
        <UsePanel list={list} note={note} onUse={onUse} />
      </div>
    </div>
  );
}

/** Beside the list, and on a phone always at the bottom. */
function UsePanel({
  list: { kind, items, perDay, unit },
  note,
  onUse,
}: React.ComponentProps<typeof SharedList>) {
  const now = useNow();
  const isList = kind === "LIST";
  const [count, setCount] = useState(perDay ?? 1);
  const today = dayKeyOf(now);
  const end = isList && finishDay(items.length, count, addDays(today, -1));
  return (
    <aside
      data-slot="panel"
      className="bg-panel rounded-panel max-lg:bg-raised max-lg:shadow-float self-start px-5 py-4.5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-(--shared-bottom,0px) max-lg:z-30 max-lg:rounded-b-none max-lg:px-4 max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      {kind !== "DAILY" && (
        <div className="flex items-center justify-between gap-4 lg:flex-col lg:items-stretch lg:gap-3">
          <h2 className="font-semibold tracking-[-0.015em] max-lg:sr-only">
            How {isList ? "many" : "much"} a day?
          </h2>
          <div className="max-lg:max-w-60 max-lg:flex-1">
            <Stepper
              label={`How ${isList ? "many" : "much"} a day`}
              value={count}
              min={1}
              max={isList ? 50 : 1440}
              step={!isList && count >= 10 ? 5 : 1}
              unit={isList ? "a day" : unit === "minutes" ? "min" : unit}
              onChange={setCount}
            />
          </div>
          {end && (
            <p className="leading-tight max-lg:text-right lg:flex lg:items-baseline lg:justify-between">
              <span className="text-muted-foreground text-small max-lg:block">
                Done on
              </span>
              <b className="text-base font-semibold">
                {dayMonthWords(instantOf(end))}
              </b>
            </p>
          )}
        </div>
      )}
      <Button
        size="lg"
        className="mt-3 w-full first:mt-0"
        onClick={() => onUse(kind === "DAILY" ? null : count)}
      >
        Use this too
      </Button>
      <p className="text-muted-foreground text-small mt-2 text-center">
        {note}
      </p>
    </aside>
  );
}
