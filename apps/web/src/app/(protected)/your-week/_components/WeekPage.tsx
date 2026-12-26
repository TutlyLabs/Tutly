"use client";

import { useState } from "react";
import Link from "next/link";
import { ImageDown, Pencil, Share2 } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { CardCanvas } from "@/components/week/CardCanvas";
import type { Choice } from "@/lib/week/card-of";
import { cardOf } from "@/lib/week/card-of";
import type { Form } from "@/lib/week/draw";
import { LOOKS } from "@/lib/week/looks";
import { ownThing } from "@/lib/week/things";
import { useWeek } from "@/lib/week/use-week";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { Panel } from "@tutly/ui/panel";
import { Skeleton } from "@tutly/ui/skeleton";
import { Switch } from "@tutly/ui/switch";
import { TabRow } from "@tutly/ui/tab-row";
import { cn } from "@tutly/utils";

import { useShare } from "./use-share";

const OWN = "own";
const HEADING = "text-base font-semibold tracking-[-0.015em]";
const FORMS: { name: Form; label: string }[] = [
  { name: "post", label: "Post" },
  { name: "story", label: "Story" },
];

function Choose({
  label,
  isOn,
  onChange,
}: {
  label: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}) {
  return (
    <label className="flex h-10 cursor-pointer items-center justify-between gap-4">
      {label}
      <Switch checked={isOn} onCheckedChange={onChange} />
    </label>
  );
}

/** One finished thing of the week as a picture, to post it anywhere. */
export default function WeekPage() {
  useHeading("Your week", "/dashboard");
  const { week, things, days, tracked, minutes, isWaiting } = useWeek();
  const { data: known } = api.planner.weekCard.useQuery(undefined, {
    staleTime: Infinity,
  });
  const link = api.planner.share.useMutation();
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [chosen, setChosen] = useState<string>();
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<Choice>({
    form: "post",
    look: LOOKS[0]!,
    hasName: true,
    hasPhoto: true,
    hasHours: false,
  });
  const set = (more: Partial<Choice>) =>
    setChoice((before) => ({ ...before, ...more }));

  const id = chosen ?? things[0]?.id ?? OWN;
  const thing =
    things.find((one) => one.id === id) ??
    ownThing(text.trim() || "My week.", days);
  const contentWith = (shareKey: string | null) =>
    cardOf({
      thing,
      tracked: tracked.find(({ tracker }) => tracker.id === thing.trackerId),
      known,
      choice,
      week,
      minutes,
      shareKey,
    });
  const { trackerId } = thing;
  const { isBusy, save, share } = useShare(async () => {
    if (!trackerId) return contentWith(null);
    const known = keys[trackerId];
    if (known) return contentWith(known);
    // The list at zero gets its link once somebody wants to show it.
    const { key } = await link.mutateAsync({ id: trackerId });
    setKeys((before) => ({ ...before, [trackerId]: key }));
    return contentWith(key);
  });

  if (isWaiting) return <Skeleton className="rounded-panel h-180" />;
  if (things.length === 0 && !days.some((count) => count > 0)) {
    return (
      <EmptyPage
        thing="calendar"
        title="Nothing finished in this week"
        action={
          <Button asChild>
            <Link href="/dashboard">Back to today</Link>
          </Button>
        }
      >
        Tick something off, and on Sunday it becomes a picture of your week.
      </EmptyPage>
    );
  }
  const person = known?.person;
  const content = contentWith(trackerId ? (keys[trackerId] ?? null) : null);

  return (
    <div className="mx-auto grid max-w-[73.5rem] gap-4 md:grid-cols-[minmax(0,1fr)_23.25rem]">
      <div className="md:bg-panel rounded-panel grid content-center justify-items-center gap-5 md:min-h-180 md:p-7">
        <TabRow
          label="Which shape"
          tabs={FORMS}
          value={choice.form}
          onChange={(form) => set({ form })}
        />
        <CardCanvas
          content={content}
          className="w-107.5 max-w-full rounded-[1.25rem] shadow-[0_18px_50px_#0000002b] max-md:w-74"
        />
      </div>

      <Panel className="flex flex-col">
        <fieldset>
          <legend className={cn(HEADING, "mb-2")}>What stands on it</legend>
          <div className="-mx-2.5 mb-5">
            {things.map(({ id: one, title, of }) => (
              <label
                key={one}
                className="has-checked:bg-background dark:has-checked:bg-raised has-focus-visible:outline-ring rounded-item flex min-h-13.5 cursor-pointer items-center gap-3.5 px-3 py-2 has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name="week-thing"
                  checked={one === id}
                  onChange={() => setChosen(one)}
                  className="checked:border-foreground size-5 shrink-0 appearance-none rounded-full border-[1.75px] border-[color-mix(in_srgb,var(--muted-foreground)_45%,var(--background))] outline-none checked:border-[6px]"
                />
                <span className="min-w-0 leading-[1.35]">
                  <b className="line-clamp-2 font-semibold">{title}</b>
                  <span className="text-muted-foreground block truncate text-sm">
                    {of}
                  </span>
                </span>
              </label>
            ))}
            <label
              className={cn(
                "rounded-item flex min-h-13.5 cursor-text items-center gap-3.5 px-3",
                id === OWN && "bg-background dark:bg-raised",
              )}
            >
              <Pencil
                className="text-muted-foreground size-4.25 shrink-0"
                aria-hidden
              />
              <input
                value={text}
                aria-label="In your own words"
                placeholder="In your own words"
                maxLength={60}
                onFocus={() => setChosen(OWN)}
                onChange={(event) => setText(event.target.value)}
                className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent font-semibold outline-none placeholder:font-normal max-md:text-base"
              />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend className={cn(HEADING, "mb-2.5")}>Colour</legend>
          <div className="mb-3.5 flex gap-2.5">
            {LOOKS.map((look) => (
              <label
                key={look.name}
                style={{ background: look.ground }}
                className="has-checked:ring-foreground ring-offset-panel has-focus-visible:outline-ring grid size-11 cursor-pointer place-items-center rounded-full ring-offset-3 outline-offset-6 has-checked:ring-2 has-focus-visible:outline-2"
              >
                <input
                  type="radio"
                  name="week-look"
                  aria-label={look.name}
                  checked={look.name === choice.look.name}
                  onChange={() => set({ look })}
                  className="sr-only"
                />
                <span
                  style={{ background: look.best }}
                  className="size-3.5 rounded-full"
                />
              </label>
            ))}
          </div>
        </fieldset>

        {person && (
          <Choose
            label="Name"
            isOn={choice.hasName}
            onChange={(hasName) => set({ hasName })}
          />
        )}
        {person?.photo && (
          <Choose
            label="Picture"
            isOn={choice.hasPhoto}
            onChange={(hasPhoto) => set({ hasPhoto })}
          />
        )}
        {known && !person && (
          <p className="text-muted-foreground text-small py-1.5">
            {known.isYoung ? (
              "Your name and picture are not on it, because you are younger than 18."
            ) : (
              <>
                Your name and picture are not on it, because we do not know how
                old you are.{" "}
                <Link href="/profile" className="underline underline-offset-4">
                  Add your birthday
                </Link>
              </>
            )}
          </p>
        )}
        {minutes > 0 && (
          <Choose
            label="Hours of focus"
            isOn={choice.hasHours}
            onChange={(hasHours) => set({ hasHours })}
          />
        )}

        <div className="mt-auto grid grid-cols-[1fr_1.5fr] gap-2 pt-5.5 *:h-11.5">
          <Button
            variant="secondary"
            disabled={isBusy}
            onClick={() => void save()}
          >
            <ImageDown />
            Save
          </Button>
          <Button disabled={isBusy} onClick={() => void share()}>
            <Share2 />
            Share
          </Button>
        </div>
        <p className="text-muted-foreground mt-3 text-center text-sm text-balance">
          {trackerId
            ? "Nothing is posted by itself. The link on it leads to your list at zero."
            : "Nothing is posted by itself."}
        </p>
      </Panel>
    </div>
  );
}
