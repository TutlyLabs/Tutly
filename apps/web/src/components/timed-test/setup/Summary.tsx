import { Eye } from "lucide-react";

import { capital, dayName, timeOfDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { Facts, Panel } from "@tutly/ui/panel";
import { formatMark, fullMarks, questionCount } from "@tutly/utils/papers";

import type { TestForm } from "./test-form";

/** Beside every step: what the test is so far, and what it still needs. */
export function Summary({
  form,
  missing,
  note,
  onTry,
  children,
}: {
  form: TestForm;
  missing: string[];
  note: string;
  onTry?: () => void;
  /** The button that goes on. */
  children: React.ReactNode;
}) {
  const { title, opensAt, paper } = form;
  return (
    <Panel title={title.trim() || "Your test"}>
      <Facts
        items={[
          { name: "Questions", value: questionCount(paper) },
          { name: "Marks", value: formatMark(fullMarks(paper)) },
          ...(opensAt
            ? [
                {
                  name: "Opens",
                  value: `${capital(dayName(opensAt))}, ${timeOfDay(opensAt)}`,
                },
              ]
            : []),
        ]}
      />
      {missing.length > 0 && (
        <div className="border-track mt-3 border-t pt-3 text-[0.90625rem]">
          <h3 className="font-semibold">Still missing</h3>
          <ul className="text-muted-foreground">
            {missing.map((thing) => (
              <li
                key={thing}
                className="before:bg-foreground relative pt-0.75 pl-4 before:absolute before:top-3.25 before:left-0.5 before:size-1.25 before:rounded-full"
              >
                {thing}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 grid gap-2">
        {onTry && (
          <Button variant="secondary" className="bg-track" onClick={onTry}>
            <Eye />
            Try it as a student
          </Button>
        )}
        {children}
      </div>
      <p className="text-muted-foreground text-small mt-3 text-center">
        {note}
      </p>
    </Panel>
  );
}
