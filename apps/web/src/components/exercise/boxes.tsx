import type { SqlTable, TextPlace } from "@tutly/utils/code-run";
import { cn } from "@tutly/utils";

import { cellsThatDiffer } from "./words";

export const CODE_TEXT =
  "font-mono text-[0.84375rem] leading-[1.6] font-medium [font-variant-ligatures:none]";

const SHOWN = 4000;

/** Long inputs would only slow the page down; the start says enough. */
const short = (text: string) =>
  text.length > SHOWN ? `${text.slice(0, SHOWN)}\n…` : text;

/** The word at the first difference, or the empty place where it is missing. */
function Marked({ text, at }: { text: string; at: TextPlace }) {
  const lines = text.split("\n");
  const before = lines.slice(0, at.line - 1);
  const line = lines[at.line - 1] ?? "";
  const start = Math.min(at.column - 1, line.length);
  const from = line.slice(0, start).search(/\S*$/);
  const length = /^\S*/.exec(line.slice(start))?.[0].length ?? 0;
  const word = line.slice(from, start + length);
  const isLong = word.length > 24;
  const [markFrom, markTo] = isLong
    ? [start, start + 1]
    : [from, start + length];
  return (
    <>
      {before.length > 0 && `${before.join("\n")}\n`}
      {line.slice(0, markFrom)}
      <mark className="bg-track -ml-1.5 rounded-[6px] px-1.5 py-px font-bold text-inherit">
        {line.slice(markFrom, markTo) || " "}
      </mark>
      {line.slice(markTo)}
      {at.line < lines.length && `\n${lines.slice(at.line).join("\n")}`}
    </>
  );
}

export function TextBox({
  title,
  text,
  mark,
  className,
}: {
  title: string;
  text: string;
  mark?: TextPlace;
  className?: string;
}) {
  const shown = short(text.replace(/\n$/, ""));
  return (
    <div
      className={cn(
        "bg-panel min-w-0 rounded-xl px-3.5 pt-2.25 pb-2.75",
        className,
      )}
    >
      <p className="text-muted-foreground mb-0.5 text-[0.8125rem]">{title}</p>
      <pre className={cn(CODE_TEXT, "break-words whitespace-pre-wrap")}>
        {mark ? <Marked text={shown} at={mark} /> : shown || " "}
      </pre>
    </div>
  );
}

/** "nums = [2,7]": the values of a function by their names. */
export const namedInput = (
  input: string,
  params: { name: string }[] | undefined,
) =>
  params
    ? input
        .split("\n")
        .map((line, index) =>
          params[index] ? `${params[index].name} = ${line}` : line,
        )
        .join("\n")
    : input;

const MOST_ROWS = 50;

/** The names stay on top and the first column at the side. */
const STAYS =
  "[&_:is(td,th):first-child]:sticky [&_:is(td,th):first-child]:left-0 [&_:is(td,th)]:bg-inherit [&_th]:sticky [&_th]:top-0 [&_th]:z-1 [&_th:first-child]:z-2";

export function TableView({
  table: { columns, rows },
  marked,
  other,
  isWide,
  ground,
  ref,
  onScroll,
}: {
  table: SqlTable;
  marked?: Set<number>;
  /** Marks the cells of a marked row that are different there. */
  other?: SqlTable;
  isWide?: boolean;
  /** The colour behind it, for a table that scrolls in a box of its own. */
  ground?: string;
  ref?: React.Ref<HTMLDivElement>;
  onScroll?: React.UIEventHandler<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      onScroll={onScroll}
      tabIndex={ground ? 0 : undefined}
      className={cn(ground ? "max-h-76 overflow-auto" : "overflow-x-auto")}
    >
      <table
        className={cn(
          CODE_TEXT,
          "border-separate border-spacing-0 text-left",
          isWide && "w-full",
          ground && STAYS,
        )}
      >
        <thead>
          <tr className={ground}>
            {columns.map((column, index) => (
              <th
                key={index}
                className="border-line text-muted-foreground border-b py-1.25 pr-4.5 font-sans text-[0.8125rem] font-medium whitespace-nowrap first:pl-1.5"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={cn(isWide && "[&>tr:last-child>td]:border-0")}>
          {rows.slice(0, MOST_ROWS).map((row, index) => {
            const differs = marked?.has(index)
              ? cellsThatDiffer(row, other?.rows[index])
              : null;
            return (
              <tr
                key={index}
                data-differs={marked?.has(index) || undefined}
                className={cn(
                  ground,
                  marked?.has(index) && "bg-track md:bg-track",
                )}
              >
                {row.map((value, column) => (
                  <td
                    key={column}
                    data-cell={differs?.has(column) || undefined}
                    className={cn(
                      "border-line border-b py-1.25 pr-4.5 align-top first:pl-1.5",
                      ground && "max-w-80 truncate",
                      differs?.has(column) &&
                        "font-bold underline decoration-2 underline-offset-4",
                    )}
                  >
                    {value === null ? (
                      <span className="text-muted-foreground">NULL</span>
                    ) : (
                      String(value)
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > MOST_ROWS && (
        <p className="text-muted-foreground text-small mt-2">
          The first {MOST_ROWS} of {rows.length} rows
        </p>
      )}
    </div>
  );
}
