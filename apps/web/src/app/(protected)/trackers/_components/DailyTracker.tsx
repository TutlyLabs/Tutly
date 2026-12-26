import { useState } from "react";
import { Check, Plus } from "lucide-react";

import { GrowingText } from "@/components/plan/GrowingText";
import { Ring } from "@/components/plan/Tick";
import { minuteWords } from "@/components/plan/words";
import {
  firstOf,
  monthBefore,
  MonthPager,
  MonthSquares,
  monthWords,
} from "@/components/track/Squares";
import { countWords, stepOf, stepWords } from "@/components/track/words";
import { FocusButton } from "@/components/focus/FocusButton";
import { countsTime, taskOf } from "@/lib/focus/task";
import { trackerKey } from "@/lib/planner/entries";
import { usePlan } from "@/lib/planner/PlannerProvider";
import {
  addAmount,
  notesOf,
  setNote,
  takeBack,
  toggleDay,
} from "@/lib/planner/tracker-edits";
import type { Tracked } from "@/lib/planner/trackers";
import { goalOf } from "@/lib/planner/trackers";
import { dayMonthWords } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Facts, Panel } from "@tutly/ui/panel";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Stepper } from "@tutly/ui/stepper";
import { TabRow } from "@tutly/ui/tab-row";
import type { DayKey } from "@tutly/utils/engagement";
import { addDays, dayKeyOf } from "@tutly/utils/engagement";

const at = (day: DayKey) => new Date(`${day}T12:00:00+05:30`);

/** So much a day, or yes and no: today large, then the months. */
export function DailyTracker({
  tracked,
  now,
}: {
  tracked: Tracked;
  now: Date;
}) {
  const { change } = usePlan();
  const today = dayKeyOf(now);
  const { tracker } = tracked;
  const isYesNo = tracker.kind === "DAILY";
  const thisMonth = firstOf(today);
  const months = [
    monthBefore(monthBefore(thisMonth)),
    monthBefore(thisMonth),
    thisMonth,
  ];
  const onToggle = isYesNo
    ? (day: DayKey) => change(toggleDay(tracked, day, new Date()))
    : undefined;
  return (
    <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <div>
        <TodayPanel tracked={tracked} today={today} />
        <Section title="Days">
          <div className="grid gap-9 max-md:hidden md:grid-cols-3">
            {months.map((month) => (
              <MonthSquares
                key={month}
                tracked={tracked}
                month={month}
                today={today}
                onToggle={onToggle}
              />
            ))}
          </div>
          <div className="md:hidden">
            <MonthPager tracked={tracked} today={today} onToggle={onToggle} />
          </div>
          <p className="text-muted-foreground text-small mt-3">
            {isYesNo
              ? "Press a day to change it."
              : "A larger square is more of it."}
          </p>
        </Section>
        <Notes tracked={tracked} today={today} />
      </div>
      <aside className="flex flex-col gap-4 max-lg:mt-7">
        <Sums tracked={tracked} today={today} />
      </aside>
    </div>
  );
}

function TodayPanel({ tracked, today }: { tracked: Tracked; today: DayKey }) {
  const { change } = usePlan();
  const { tracker, days } = tracked;
  const { kind, unit, title } = tracker;
  const isYesNo = kind === "DAILY";
  const goal = goalOf(tracker) ?? 1;
  const amount = days.get(today) ?? 0;
  const yesterday = days.get(addDays(today, -1)) ?? 0;
  const isDone = amount >= goal;
  const hasTimer = countsTime(tracked);
  const add = (much: number, day = today) =>
    change(addAmount(tracker, much, day));
  return (
    <div
      data-slot="panel"
      className="bg-panel rounded-panel flex flex-wrap items-center gap-x-4.5 gap-y-4 px-5 py-4.5"
    >
      <Ring
        isOn={isDone}
        share={isDone ? 0 : amount / goal}
        className="*:first:stroke-track size-16"
      />
      <div className="min-w-0 flex-1">
        <p className="text-section">
          {isYesNo
            ? isDone
              ? "Done today"
              : "Not yet today"
            : `${amount} of ${goal} ${unit} today`}
        </p>
        {yesterday > 0 && (
          <p className="text-muted-foreground text-small mt-0.5">
            {isYesNo
              ? "Done yesterday as well"
              : `Yesterday ${countWords(yesterday, unit)}`}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2 max-md:w-full max-md:*:flex-1">
        {isYesNo ? (
          <Button
            variant={isDone ? "secondary" : "default"}
            aria-label={`${isDone ? "Not done" : "Tick"}: ${title}`}
            onClick={() => change(toggleDay(tracked, today, new Date()))}
          >
            {!isDone && <Check />}
            {isDone ? "Not done" : "Tick"}
          </Button>
        ) : (
          <>
            {amount > 0 && (
              <Button
                variant="secondary"
                onClick={() => change(takeBack(tracked, new Date()))}
              >
                Undo
              </Button>
            )}
            <OtherAmount
              usual={goal}
              unit={unit}
              onAdd={(much, isYesterday) =>
                add(much, isYesterday ? addDays(today, -1) : today)
              }
            />
            <Button
              variant={isDone || hasTimer ? "secondary" : "default"}
              onClick={() => add(stepOf(tracked, today))}
            >
              <Plus />
              {stepWords(tracked, today)}
            </Button>
            {hasTimer && (
              <FocusButton
                task={taskOf(
                  { id: trackerKey(tracker.id), todo: null, tracked },
                  title,
                )}
                label="Start"
                className="max-md:basis-full"
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Another number, or one for yesterday. */
function OtherAmount({
  usual,
  unit,
  onAdd,
}: {
  usual: number;
  unit: string;
  onAdd: (amount: number, isYesterday: boolean) => void;
}) {
  const step = usual >= 10 ? 5 : 1;
  const [isOpen, setOpen] = useState(false);
  const [amount, setAmount] = useState(usual);
  const [day, setDay] = useState<"today" | "yesterday">("today");
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="secondary">Other</Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-col gap-3.5 p-4">
        <TabRow
          quiet
          label="Which day"
          tabs={[
            { name: "today", label: "Today" },
            { name: "yesterday", label: "Yesterday" },
          ]}
          value={day}
          onChange={setDay}
        />
        <div className="flex items-center justify-between gap-3">
          <Stepper
            label="How much"
            value={amount}
            min={step}
            max={1440}
            step={step}
            onChange={setAmount}
          />
          <span className="text-muted-foreground">{unit}</span>
        </div>
        <Button
          onClick={() => {
            onAdd(amount, day === "yesterday");
            setOpen(false);
          }}
        >
          Add
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function Notes({ tracked, today }: { tracked: Tracked; today: DayKey }) {
  const { change } = usePlan();
  const notes = notesOf(tracked);
  const own = notes.find(({ day }) => day === today);
  return (
    <Section title="Notes">
      <Rows>
        <NoteRow day={today}>
          <GrowingText
            value={own?.note ?? ""}
            aria-label="A line about today"
            placeholder="A line about today"
            maxLength={2000}
            onText={(note) =>
              change(setNote(tracked.tracker, today, note, new Date()))
            }
          />
        </NoteRow>
        {notes
          .filter(({ day }) => day !== today)
          .map(({ id, day, note }) => (
            <NoteRow key={id} day={day}>
              <p className="whitespace-pre-line">{note}</p>
            </NoteRow>
          ))}
      </Rows>
    </Section>
  );
}

const NoteRow = ({
  day,
  children,
}: {
  day: DayKey;
  children: React.ReactNode;
}) => (
  <li className="gap-x-6 py-3 md:grid md:grid-cols-[7.5rem_minmax(0,1fr)]">
    <span className="text-muted-foreground text-small">
      {dayMonthWords(at(day))}
    </span>
    {children}
  </li>
);

/** The usual day, so that one long day does not change it. */
function middleOf(amounts: number[]): number {
  const sorted = [...amounts].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function Sums({ tracked, today }: { tracked: Tracked; today: DayKey }) {
  const { tracker, days } = tracked;
  const month = firstOf(today);
  const inMonth = [...days].filter(([day]) => day >= month && day <= today);
  const [first] = [...days.keys()].sort();
  if (!first) return null;
  const sum = (list: [DayKey, number][]) =>
    list.reduce((total, [, amount]) => total + amount, 0);
  const isYesNo = tracker.kind === "DAILY";
  const words = (amount: number) =>
    tracker.unit === "minutes" ? minuteWords(amount) : String(amount);
  const total = tracker.unit === "minutes" ? "Time" : "Together";
  return (
    <>
      <Panel title={monthWords(month)}>
        <Facts
          items={[
            { name: "Days", value: inMonth.length },
            ...(isYesNo || inMonth.length === 0
              ? []
              : [
                  { name: total, value: words(sum(inMonth)) },
                  {
                    name: "Usually",
                    value: words(middleOf(inMonth.map(([, amount]) => amount))),
                  },
                ]),
          ]}
        />
      </Panel>
      {firstOf(first) < month && (
        <Panel title={`Since ${monthWords(firstOf(first))}`}>
          <Facts
            items={[
              { name: "Days", value: days.size },
              ...(isYesNo
                ? []
                : [{ name: total, value: words(sum([...days])) }]),
            ]}
          />
        </Panel>
      )}
    </>
  );
}
