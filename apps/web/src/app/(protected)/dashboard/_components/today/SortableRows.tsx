import { useState } from "react";

import type { RowContext } from "@/components/plan/EntryRow";
import { EntryRow } from "@/components/plan/EntryRow";
import { actionOf } from "@/components/plan/facts";
import { MoveSheet } from "@/components/plan/MoveMenu";
import { OpenTodo, TodoSheet } from "@/components/plan/TodoDetails";
import { dropList, useDrag } from "@/components/plan/use-drag";
import { usePlanActions } from "@/components/plan/use-plan-actions";
import type { Entry } from "@/lib/planner/entries";
import { isMovable } from "@/lib/planner/entries";
import { useIsMobile } from "@tutly/hooks";
import { Rows } from "@tutly/ui/row";
import type { DayKey } from "@tutly/utils/engagement";

/** Rows in the order of the student: open them, move them, drag them. */
export function SortableRows({
  entries,
  day,
  context,
  leaving,
  children,
}: {
  entries: readonly Entry[];
  /** `null` is "Later". */
  day: DayKey | null;
  context: RowContext;
  leaving: ReadonlySet<string>;
  /** Rows that always stand at the end. */
  children?: React.ReactNode;
}) {
  const { place } = usePlanActions();
  const isPhone = useIsMobile();
  const [openId, setOpenId] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);

  // What has a time stands by the clock and is not dragged.
  const sorted = entries.filter(
    (entry) =>
      entry.time === null && isMovable(entry) && !leaving.has(entry.id),
  );
  const putAt = (id: string, index: number) => {
    const entry = sorted.find((item) => item.id === id);
    const others = sorted.filter((item) => item.id !== id);
    if (entry && index >= 0 && index <= others.length)
      place(entry, others, index, day);
  };
  const drag = useDrag((id, spot) => putAt(id, spot.index));

  const others = sorted.filter(({ id }) => id !== drag.lifted?.id);
  const spot = drag.lifted?.spot;
  const lineAt = (id: string) => {
    if (!spot) return null;
    if (others[spot.index]?.id === id) return "above";
    const isLast = others[others.length - 1]?.id === id;
    return isLast && spot.index === others.length ? "below" : null;
  };

  const primary = entries.find(
    ({ work }) => work && actionOf(work, context.now),
  );
  const moving = entries.find(({ id }) => id === movingId);
  const sheet = isPhone && entries.find(({ id }) => id === openId);

  return (
    <>
      <Rows {...dropList(day)}>
        {entries.map((entry) => {
          const { id, todo, work } = entry;
          if (!isPhone && id === openId && todo && !work) {
            return (
              <OpenTodo
                key={id}
                entry={entry}
                todo={todo}
                onToggle={context.toggle}
                onClose={() => setOpenId(null)}
              />
            );
          }
          return (
            <EntryRow
              key={id}
              entry={entry}
              context={context}
              isPrimary={entry === primary}
              isLeaving={leaving.has(id)}
              drag={drag}
              dropLine={lineAt(id)}
              onOpen={todo && !work ? () => setOpenId(id) : undefined}
              onMove={() => setMovingId(id)}
              onNudge={(by) =>
                putAt(id, sorted.findIndex((item) => item.id === id) + by)
              }
            />
          );
        })}
        {children}
      </Rows>
      {moving && <MoveSheet entry={moving} onClose={() => setMovingId(null)} />}
      {sheet && sheet.todo && !sheet.work && (
        <TodoSheet
          entry={sheet}
          todo={sheet.todo}
          onToggle={context.toggle}
          onMove={() => {
            setMovingId(sheet.id);
            setOpenId(null);
          }}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}
