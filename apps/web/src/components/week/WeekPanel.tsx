"use client";

import Link from "next/link";

import { YOUR_WEEK } from "@/lib/planner/hrefs";
import { cardOf } from "@/lib/week/card-of";
import { LOOKS } from "@/lib/week/looks";
import { isCardTime } from "@/lib/week/things";
import { useWeek } from "@/lib/week/use-week";
import { listWords } from "@/lib/week/words";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";

import { CardCanvas } from "./CardCanvas";

/** On Sunday evening, and only when something was finished. */
export function WeekPanel({ now }: { now: Date }) {
  return isCardTime(now) ? <Ready /> : null;
}

function Ready() {
  const { week, things, tracked, minutes, isWaiting } = useWeek();
  const { data: known } = api.planner.weekCard.useQuery(undefined, {
    staleTime: Infinity,
  });
  const [thing] = things;
  if (isWaiting || !thing) return null;
  const content = cardOf({
    thing,
    tracked: tracked.find(({ tracker }) => tracker.id === thing.trackerId),
    known,
    choice: {
      form: "post",
      look: LOOKS[0]!,
      hasName: true,
      hasPhoto: true,
      hasHours: false,
    },
    week,
    minutes,
    shareKey: null,
  });
  return (
    <Panel className="mt-6.5 flex items-center gap-7 p-5.5 max-md:mt-4.5 max-md:gap-4 max-md:p-3.5">
      <CardCanvas
        content={content}
        className="w-46 shrink-0 rounded-xl max-md:w-32 max-md:rounded-[0.625rem]"
      />
      <div className="min-w-0">
        <h2 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.03em] max-md:text-[1.1875rem]">
          Your week is done
        </h2>
        <p className="text-muted-foreground mt-1 mb-4.5 max-md:mb-3 max-md:text-[0.90625rem]">
          {listWords(things)}
        </p>
        <Button asChild>
          <Link href={YOUR_WEEK}>See your card</Link>
        </Button>
      </div>
    </Panel>
  );
}
