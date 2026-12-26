"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, X } from "lucide-react";

import { MonthGrid } from "@/components/plan/MonthGrid";
import { dayWords } from "@/components/plan/words";
import { useHeading } from "@/components/shell/heading";
import { iconFor } from "@/components/track/icons";
import { KindCards } from "@/components/track/KindCards";
import { trackerHref, TRACKERS } from "@/lib/planner/hrefs";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { useNow } from "@/lib/planner/use-now";
import type { NewTracker } from "@/lib/planner/tracker-edits";
import { addTracker, textOf, withIds } from "@/lib/planner/tracker-edits";
import { forecastOf, trackedOf } from "@/lib/planner/trackers";
import type { Tracker, TrackerItem } from "@/lib/planner/types";
import { dayMonthWords } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Facts, Panel } from "@tutly/ui/panel";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { Stepper } from "@tutly/ui/stepper";
import { Textarea } from "@tutly/ui/textarea";
import type { DayKey } from "@tutly/utils/engagement";
import { dayKeyOf } from "@tutly/utils/engagement";
import { readList } from "@tutly/utils/planner";

type Kind = Tracker["kind"];
const KINDS: Kind[] = ["LIST", "AMOUNT", "DAILY"];
const MOST_ITEMS = 1000;

interface Draft {
  kind: Kind;
  title: string;
  list: string;
  unit: string;
  perDay: number;
  until: DayKey | null;
  untilName: string;
}

const EMPTY: Draft = {
  kind: "LIST",
  title: "",
  list: "",
  unit: "minutes",
  perDay: 1,
  until: null,
  untilName: "",
};
const USUAL: Record<Kind, number> = { LIST: 1, AMOUNT: 20, DAILY: 1 };

/** A pasted syllabus must not be lost by a wrong step back. */
const DRAFT_KEY = "tutly:tracker-draft";
const readDraft = (): Partial<Draft> => {
  try {
    return JSON.parse(
      sessionStorage.getItem(DRAFT_KEY) ?? "{}",
    ) as Partial<Draft>;
  } catch {
    return {};
  }
};
const writeDraft = (draft: Draft | null) => {
  try {
    if (draft) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // The form still works, it is only not kept.
  }
};

const draftOf = (tracker: Tracker): Draft => ({
  kind: tracker.kind,
  title: tracker.title,
  list: textOf(tracker.items),
  unit: tracker.unit,
  perDay: tracker.perDay ?? 0,
  until: tracker.until,
  untilName: tracker.untilName,
});

/** What the items are, as well as one can tell. */
function unitOf(items: readonly Pick<TrackerItem, "title" | "link">[]) {
  if (items.some(({ title }) => /chapter/i.test(title))) return "chapters";
  const links = items.filter(({ link }) => link).length;
  return links > items.length / 2 ? "problems" : "topics";
}

export function TrackerForm() {
  const params = useSearchParams();
  const { trackers, isReady } = usePlan();
  const id = params.get("id");
  const known = trackers.find((tracker) => tracker.id === id);
  useHeading(
    id ? "Edit tracker" : "New tracker",
    id ? trackerHref(id) : TRACKERS,
  );
  if (id && !known && !isReady) return null;
  const asked = KINDS.find((kind) => kind === params.get("kind"));
  return <Form key={known?.id ?? "new"} known={known} asked={asked} />;
}

function Form({ known, asked }: { known?: Tracker; asked?: Kind }) {
  const router = useRouter();
  const { trackers, entries, change } = usePlan();
  const now = useNow();
  const today = dayKeyOf(now);
  const [draft, setDraft] = useState<Draft>(() => {
    if (known) return draftOf(known);
    const kept = { ...EMPTY, ...readDraft() };
    return asked && asked !== kept.kind
      ? { ...kept, kind: asked, perDay: USUAL[asked] }
      : kept;
  });
  const set = (more: Partial<Draft>) =>
    setDraft((before) => ({ ...before, ...more }));
  useEffect(() => {
    if (!known) writeDraft(draft);
  }, [draft, known]);

  const { kind, title, list, perDay, until, untilName } = draft;
  const isList = kind === "LIST";
  const items = useMemo(
    () => withIds(known?.items ?? [], isList ? readList(list) : []),
    [known, isList, list],
  );
  const fields: NewTracker = {
    title: title.trim(),
    icon: known?.icon !== "target" && known ? known.icon : iconFor(title),
    kind,
    unit: isList ? known?.unit || unitOf(items) : draft.unit.trim(),
    perDay: kind === "DAILY" || perDay === 0 ? null : perDay,
    until: isList ? until : null,
    untilName: isList && until ? untilName.trim() : "",
    items,
  };
  const missing = !fields.title
    ? "It still needs a name"
    : isList && items.length === 0
      ? "Add at least one line to the list"
      : items.length > MOST_ITEMS
        ? `A list can have ${MOST_ITEMS} lines. This one has ${items.length}`
        : kind === "AMOUNT" && !fields.unit
          ? "Say what you count"
          : null;

  function save() {
    if (missing) return;
    writeDraft(null);
    if (known) {
      change({ trackers: [{ id: known.id, set: fields }] });
      router.push(trackerHref(known.id));
      return;
    }
    const { id, ...changes } = addTracker(trackers, fields);
    change(changes);
    router.replace(trackerHref(id));
  }

  return (
    <form
      className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="flex flex-col gap-6">
        {!known && (
          <KindCards
            chosen={kind}
            onChoose={(next) => set({ kind: next, perDay: USUAL[next] })}
          />
        )}
        <Field label="Name">
          <Input
            value={title}
            maxLength={200}
            autoFocus={!known && !!asked}
            placeholder={
              isList
                ? "Operating systems, syllabus"
                : kind === "AMOUNT"
                  ? "Guitar"
                  : "Asleep before midnight"
            }
            onChange={(event) => set({ title: event.target.value })}
          />
        </Field>
        {isList && (
          <Field
            label="The list"
            hint="Paste or type, one per line. A line with # begins a part, and links stay on their line."
          >
            <Textarea
              value={list}
              rows={10}
              className="max-h-[60dvh] min-h-60 resize-y"
              placeholder={
                "# Processes and threads\nProcess states\nContext switch"
              }
              onChange={(event) => set({ list: event.target.value })}
            />
          </Field>
        )}
        {kind === "AMOUNT" && (
          <Field label="What you count">
            <Input
              value={draft.unit}
              maxLength={30}
              list="tracker-units"
              onChange={(event) => set({ unit: event.target.value })}
            />
            <datalist id="tracker-units">
              {["minutes", "pages", "problems", "words", "kilometres"].map(
                (unit) => (
                  <option key={unit} value={unit} />
                ),
              )}
            </datalist>
          </Field>
        )}
        {kind !== "DAILY" && (
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="mb-2 font-semibold">How many a day</p>
              <div className="w-fit">
                <Stepper
                  label="How many a day"
                  value={perDay}
                  min={isList ? 0 : 1}
                  max={isList ? 50 : 1440}
                  step={!isList && perDay >= 10 ? 5 : 1}
                  onChange={(next) => set({ perDay: next })}
                />
              </div>
              {isList && perDay === 0 && (
                <p className="text-muted-foreground text-small mt-1.5">
                  As it comes. It is not on your daily list then.
                </p>
              )}
            </div>
            {isList && (
              <Until
                day={until}
                name={untilName}
                now={now}
                onChange={(next) => set(next)}
              />
            )}
          </div>
        )}
      </div>
      <aside className="max-lg:mt-7">
        <Summary
          fields={fields}
          known={known}
          entries={entries}
          missing={missing}
          today={today}
          onPerDay={(next) => set({ perDay: next })}
        />
      </aside>
    </form>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block font-semibold">{label}</span>
      {children}
      {hint && (
        <span className="text-muted-foreground text-small mt-1.5 block">
          {hint}
        </span>
      )}
    </label>
  );
}

function Until({
  day,
  name,
  now,
  onChange,
}: {
  day: DayKey | null;
  name: string;
  now: Date;
  onChange: (next: { until?: DayKey | null; untilName?: string }) => void;
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <div>
      <p className="mb-2 font-semibold">Until</p>
      <div className="flex gap-2">
        <Popover open={isOpen} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button variant="secondary" className="font-medium">
              <CalendarDays />
              {day ? dayWords(day, now) : "No date"}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-76 p-3">
            <MonthGrid
              value={day}
              today={dayKeyOf(now)}
              onChoose={(until) => {
                onChange({ until, untilName: name || "exam" });
                setOpen(false);
              }}
            />
          </PopoverContent>
        </Popover>
        {day && (
          <>
            <Input
              value={name}
              aria-label="What is on that day"
              placeholder="exam"
              maxLength={60}
              onChange={(event) => onChange({ untilName: event.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="No date"
              onClick={() => onChange({ until: null })}
            >
              <X />
            </Button>
          </>
        )}
      </div>
      {!day && (
        <p className="text-muted-foreground text-small mt-1.5">
          Leave it out when there is no exam.
        </p>
      )}
    </div>
  );
}

const cased = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What it will be, before it is started. */
function Summary({
  fields,
  known,
  entries,
  missing,
  today,
  onPerDay,
}: {
  fields: NewTracker;
  known?: Tracker;
  entries: ReturnType<typeof usePlan>["entries"];
  missing: string | null;
  today: DayKey;
  onPerDay: (perDay: number) => void;
}) {
  const now = new Date(`${today}T12:00:00+05:30`);
  const preview: Tracker = {
    id: known?.id ?? "",
    createdAt: known?.createdAt ?? now,
    order: 0,
    finishedAt: null,
    deletedAt: null,
    icon: "target",
    unit: "",
    perDay: null,
    until: null,
    untilName: "",
    items: [],
    ...fields,
  };
  const [tracked] = trackedOf([preview], known ? entries : []);
  const forecast = tracked && forecastOf(tracked, today);
  const { items, unit, perDay, until } = preview;
  // What is planned here, not how fast it went so far.
  const end = perDay
    ? forecast?.others.find((other) => other.perDay === perDay)?.day
    : forecast?.day;
  const groups = new Set(items.map(({ group }) => group)).size;
  const dateOf = (day: DayKey) =>
    dayMonthWords(new Date(`${day}T12:00:00+05:30`));
  // With an exam only a number that is enough helps.
  const better =
    forecast?.exam && perDay && forecast.exam.perDay > perDay
      ? forecast.exam.perDay
      : null;
  return (
    <Panel className="lg:sticky lg:top-0">
      <h2 className="font-semibold tracking-[-0.015em]">
        {fields.title || "Your tracker"}
      </h2>
      <div className="mt-2">
        <Facts
          items={[
            ...(fields.kind === "LIST"
              ? [
                  { name: cased(unit || "topics"), value: items.length },
                  ...(groups > 1 ? [{ name: "Parts", value: groups }] : []),
                  ...(end && items.length > 0
                    ? [{ name: "Done on", value: dateOf(end) }]
                    : []),
                ]
              : fields.kind === "AMOUNT"
                ? [{ name: "Every day", value: `${perDay ?? 0} ${unit}` }]
                : [{ name: "Every day", value: "Yes or no" }]),
          ]}
        />
      </div>
      {better && until && (
        <div className="border-line mt-2.5 border-t pt-3">
          <p className="text-muted-foreground text-small">
            {better} a day would be done before {dateOf(until)}.
          </p>
          <Button
            type="button"
            variant="secondary"
            className="mt-2.5 w-full"
            onClick={() => onPerDay(better)}
          >
            Take {better} a day
          </Button>
        </div>
      )}
      {missing && (
        <p className="text-muted-foreground text-small mt-2.5">{missing}</p>
      )}
      <Button type="submit" disabled={!!missing} className="mt-3 w-full">
        {known ? "Save" : "Start"}
      </Button>
    </Panel>
  );
}
