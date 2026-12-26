"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { cn } from "@tutly/utils";

import type { List, Use } from "./read-list";

const USES: { use: Use; label: string }[] = [
  { use: "username", label: "Roll number" },
  { use: "name", label: "Name" },
  { use: "email", label: "Email" },
  { use: "none", label: "Leave out" },
];
const SHOWN = 4;

/** The first rows of the sheet itself, below what each column is for. */
export function Columns({
  list: { head, rows, uses },
  onChange,
}: {
  list: List;
  onChange: (uses: Use[]) => void;
}) {
  const choose = (column: number, use: Use) =>
    onChange(
      uses.map((other, i) => {
        if (i === column) return use;
        // Names may stand in two columns, a number and an address in one.
        return other === use && use !== "none" && use !== "name"
          ? "none"
          : other;
      }),
    );
  return (
    <div>
      <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <table className="w-full border-collapse text-left text-[0.90625rem]">
          <thead>
            <tr>
              {uses.map((use, i) => (
                <th
                  key={i}
                  className="min-w-34 pr-1.5 pb-1.5 align-top font-normal last:pr-0"
                >
                  <Select
                    value={use}
                    onValueChange={(value) => choose(i, value as Use)}
                  >
                    <SelectTrigger
                      aria-label={`Column ${i + 1}${head?.[i] ? `, ${head[i]}` : ""}`}
                      className={cn(
                        "w-full",
                        use === "none" && "text-muted-foreground",
                      )}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {USES.map(({ use: value, label }) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {head?.[i] && (
                    <span className="text-muted-foreground text-small mt-1.5 block truncate px-3">
                      {head[i]}
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, SHOWN).map((row, index) => (
              <tr key={index}>
                {row.map((cell, i) => (
                  <td
                    key={i}
                    className={cn(
                      "border-line max-w-64 truncate border-t px-3 py-2.75",
                      uses[i] === "none" && "text-muted-foreground",
                    )}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN && (
        <p className="text-muted-foreground text-small mt-2.5 px-3">
          and {rows.length - SHOWN} more{" "}
          {rows.length - SHOWN === 1 ? "row" : "rows"}
        </p>
      )}
    </div>
  );
}
