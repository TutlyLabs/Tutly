import { instantOf } from "@/components/plan/words";
import { dayMonthWords } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Stepper } from "@tutly/ui/stepper";
import type { DayKey } from "@tutly/utils/engagement";

/** Beside what a friend has shared, and on a phone always at the bottom. */
export function TakePanel({
  question,
  value,
  max,
  step,
  unit,
  onChange,
  end,
  note,
  isBusy,
  onTake,
}: {
  /** "How many a day?", or `null` when there is nothing to choose. */
  question: string | null;
  value: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (value: number) => void;
  end: DayKey | null;
  /** Below the button: what happens then. */
  note: string;
  isBusy?: boolean;
  onTake: () => void;
}) {
  return (
    <aside
      data-slot="panel"
      className="bg-panel rounded-panel max-lg:bg-raised max-lg:shadow-float self-start px-5 py-4.5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-(--shared-bottom,0px) max-lg:z-30 max-lg:rounded-b-none max-lg:px-4 max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      {question && (
        <div className="flex items-center justify-between gap-4 lg:flex-col lg:items-stretch lg:gap-3">
          <h2 className="font-semibold tracking-[-0.015em] max-lg:sr-only">
            {question}
          </h2>
          <div className="max-lg:max-w-60 max-lg:flex-1">
            <Stepper
              label={question}
              value={value}
              min={1}
              max={max}
              step={step}
              unit={unit}
              onChange={onChange}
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
        disabled={isBusy}
        onClick={onTake}
      >
        Use this too
      </Button>
      <p className="text-muted-foreground text-small mt-2 text-center">
        {note}
      </p>
    </aside>
  );
}
