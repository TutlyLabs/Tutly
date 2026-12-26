import { useRouter } from "next/navigation";

import { trackerHref } from "@/lib/planner/hrefs";
import { usePlan } from "@/lib/planner/PlannerProvider";
import { addTracker, copyOf } from "@/lib/planner/tracker-edits";
import { Button } from "@tutly/ui/button";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import type { ReadyMade } from "@tutly/utils/planner";
import { READY_MADE } from "@tutly/utils/planner";

import { iconOf } from "./icons";
import { countWords } from "./words";

const NUMBERS = { minutes: "minutes a day" } as Record<string, string>;

function factsOf({ kind, items, unit, perDay }: ReadyMade): string {
  if (kind === "DAILY") return "Every day";
  if (kind === "AMOUNT") return `${perDay} ${NUMBERS[unit] ?? `${unit} a day`}`;
  const groups = new Set(items.map(({ group }) => group)).size;
  const size = countWords(items.length, unit);
  return groups > 1 ? `${size} in ${groups} parts` : size;
}

/** Lists for every learner. One press makes an own copy. */
export function ReadyMadeRows({ most }: { most?: number }) {
  const router = useRouter();
  const { trackers, change } = usePlan();
  const taken = new Set(trackers.map(({ title }) => title));
  const list = READY_MADE.filter(({ title }) => !taken.has(title)).slice(
    0,
    most,
  );
  const use = (made: ReadyMade) => {
    const { id, ...changes } = addTracker(trackers, copyOf(made, made.perDay));
    change(changes);
    router.push(trackerHref(id));
  };
  const half = Math.ceil(list.length / 2);
  return (
    <div className="max-lg:[&>ul+ul]:border-line grid gap-x-10 lg:grid-cols-2 max-lg:[&>ul+ul]:border-t">
      {[list.slice(0, half), list.slice(half)].map((column, index) => (
        <Rows key={index}>
          {column.map((made) => {
            const Icon = iconOf(made.icon);
            return (
              <Row
                key={made.key}
                lead={
                  <RowMark>
                    <Icon aria-hidden />
                  </RowMark>
                }
                title={made.title}
                facts={factsOf(made)}
              >
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Use ${made.title}`}
                  onClick={() => use(made)}
                >
                  Use this
                </Button>
              </Row>
            );
          })}
        </Rows>
      ))}
    </div>
  );
}
