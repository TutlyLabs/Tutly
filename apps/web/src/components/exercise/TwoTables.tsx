import { useEffect, useRef } from "react";

import type { SqlTable } from "@tutly/utils/code-run";
import { cn } from "@tutly/utils";

import { TableView } from "./boxes";

const GROUND = "bg-panel md:bg-background";
const GAP = 16;

/**
 * Two tables that scroll as one, and open at the first cell that differs. Their
 * first columns stay, so a row never loses its name.
 */
export function TwoTables({
  tables,
  className,
}: {
  tables: { title: string; table: SqlTable; marked?: Set<number> }[];
  className?: string;
}) {
  const boxes = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    for (const box of boxes.current) {
      const row = box?.querySelector<HTMLElement>("[data-differs]");
      const head = box?.querySelector("thead");
      if (!box || !row || !head) continue;
      // One row before it stays in sight, and the first column at the side.
      if (row.offsetTop + row.offsetHeight > box.clientHeight)
        box.scrollTop = row.offsetTop - head.offsetHeight - row.offsetHeight;
      const cell = row.querySelector<HTMLElement>("[data-cell]");
      const name = row.querySelector<HTMLElement>("td");
      if (cell && name && cell.offsetLeft + cell.offsetWidth > box.clientWidth)
        box.scrollLeft = cell.offsetLeft - name.offsetWidth - GAP;
    }
  }, []);

  return (
    <div className={cn("grid gap-2 md:grid-cols-2", className)}>
      {tables.map(({ title, table, marked }, side) => (
        <section
          key={side}
          aria-label={title}
          className={cn("min-w-0 rounded-xl px-3.5 pt-2.25 pb-3", GROUND)}
        >
          <p className="text-muted-foreground mb-0.5 text-[0.8125rem]">
            {title}
          </p>
          <TableView
            isWide
            ground={GROUND}
            table={table}
            other={tables[1 - side]?.table}
            marked={marked}
            ref={(box) => {
              boxes.current[side] = box;
            }}
            onScroll={({ currentTarget: { scrollLeft, scrollTop } }) => {
              const other = boxes.current[1 - side];
              // Setting the same place again tells nobody, so this ends here.
              other?.scrollTo({ left: scrollLeft, top: scrollTop });
            }}
          />
        </section>
      ))}
    </div>
  );
}
