import { dateWords, endOfCourse } from "@/lib/own-course/words";
import { useNow } from "@/lib/planner/use-now";
import { Button } from "@tutly/ui/button";
import { Facts, Panel } from "@tutly/ui/panel";
import { Stepper } from "@tutly/ui/stepper";
import { dayKeyOf } from "@tutly/utils/engagement";

const MOST_PER_WEEK = 50;

/** What it will be, and the button. */
export function MakePanel({
  title,
  total,
  left = total,
  perWeek,
  onPerWeek,
  missing,
  isBusy,
  action,
  note,
}: {
  title: string;
  total: number;
  /** How many are still to watch. */
  left?: number;
  /** 0 is "as it comes". */
  perWeek: number;
  onPerWeek: (perWeek: number) => void;
  /** What it still needs. */
  missing: string | null;
  isBusy: boolean;
  action: string;
  note?: string;
}) {
  const today = dayKeyOf(useNow());
  return (
    <Panel className="lg:sticky lg:top-0">
      <h2 className="font-semibold tracking-[-0.015em]">
        {title || "Your course"}
      </h2>
      <div className="mt-2">
        <Facts items={[{ name: "Classes", value: total }]} />
      </div>
      <div className="border-line mt-2.5 border-t pt-3.5">
        <h3 className="mb-2.5 font-semibold tracking-[-0.015em]">
          How many a week?
        </h3>
        <Stepper
          label="How many a week"
          value={perWeek}
          min={0}
          max={MOST_PER_WEEK}
          unit="a week"
          onChange={onPerWeek}
        />
        {perWeek === 0 ? (
          <p className="text-muted-foreground text-small mt-3">
            As it comes. It is not on your daily list then.
          </p>
        ) : (
          left > 0 && (
            <p className="mt-3 flex items-baseline justify-between gap-3">
              <span className="text-muted-foreground text-small">Done on</span>
              <b className="text-base font-semibold">
                {dateWords(endOfCourse(left, perWeek, today))}
              </b>
            </p>
          )
        )}
      </div>
      <Button
        type="submit"
        size="lg"
        disabled={missing !== null || isBusy}
        className="mt-4 w-full"
      >
        {action}
      </Button>
      {(missing ?? note) && (
        <p className="text-muted-foreground text-small mt-2 text-center">
          {missing ?? note}
        </p>
      )}
    </Panel>
  );
}
