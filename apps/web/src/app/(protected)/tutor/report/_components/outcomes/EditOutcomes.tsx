import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";

import { useRefresh } from "@/hooks/use-refresh";
import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { RowMark } from "@tutly/ui/row";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import {
  numberOutcomes,
  OUTCOME_LIMITS,
  outcomesFrom,
} from "@tutly/utils/papers";

import type { CourseOutcomes } from "./count";
import { reportHref } from "../hrefs";
import { problemWith } from "./FirstOutcomes";

interface Line {
  key: number;
  number?: number;
  text: string;
}

export function EditOutcomes({
  courseId,
  course: { outcomes, questions },
}: {
  courseId: string;
  course: CourseOutcomes;
}) {
  const router = useRouter();
  const refresh = useRefresh();
  const nextKey = useRef(outcomes.length);
  const [lines, setLines] = useState<Line[]>(() =>
    outcomes.map((outcome, key) => ({ ...outcome, key })),
  );
  const save = api.outcomes.save.useMutation({
    onSuccess: () => {
      toast.saved("outcomes");
      refresh();
      router.push(reportHref(courseId, "outcomes"));
    },
    onError: (error) => toast.failed("save the outcomes", error),
  });

  const numbered = numberOutcomes(
    lines,
    outcomes.map(({ number }) => number),
    questions.every((question) => question.outcomes.length === 0),
  );
  const filled = lines.filter(({ text }) => text.trim());
  const problem = problemWith(lines.map(({ text }) => text.trim()));
  const left = new Set(filled.flatMap(({ number }) => number ?? []));
  const owned = questions.filter((question) => question.outcomes.length > 0);
  const losing = owned.filter((question) =>
    question.outcomes.some((number) => !left.has(number)),
  ).length;

  const change = (key: number, text: string) =>
    setLines(
      lines.map((line) => (line.key === key ? { ...line, text } : line)),
    );
  /** A list that is pasted into one line becomes several. */
  const paste = (at: number, text: string) => {
    const words = outcomesFrom(text);
    if (words.length < 2) return false;
    const more = words.map((line) => ({ key: nextKey.current++, text: line }));
    const isEmpty = !lines[at]!.text.trim() && !lines[at]!.number;
    setLines([
      ...lines.slice(0, isEmpty ? at : at + 1),
      ...more,
      ...lines.slice(at + 1),
    ]);
    return true;
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({
          courseId,
          outcomes: filled.map(({ number, text }) => ({
            number,
            text: text.replace(/\s+/g, " ").trim(),
          })),
        });
      }}
      className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
    >
      <div>
        <ul className="grid gap-2.5">
          {lines.map(({ key, text }, index) => (
            <li key={key} className="flex items-center gap-3">
              <RowMark className="text-sm font-medium">
                {numbered[index]!.number}
              </RowMark>
              <Textarea
                value={text}
                rows={1}
                // Only a line that was just added is empty.
                autoFocus={!text && index === lines.length - 1}
                aria-label={`Outcome ${numbered[index]!.number}`}
                onChange={(event) => change(key, event.currentTarget.value)}
                onPaste={(event) => {
                  if (paste(index, event.clipboardData.getData("text")))
                    event.preventDefault();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
                className="min-h-11 resize-none"
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Delete outcome ${numbered[index]!.number}`}
                onClick={() =>
                  setLines(lines.filter((line) => line.key !== key))
                }
                className="text-muted-foreground relative shrink-0 after:absolute after:-inset-1"
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="secondary"
          disabled={lines.length >= OUTCOME_LIMITS.count}
          onClick={() =>
            setLines([...lines, { key: nextKey.current++, text: "" }])
          }
          className="mt-3"
        >
          <Plus />
          Add one
        </Button>
      </div>
      <Panel title={plural(filled.length, "outcome")}>
        <p role="status" className="text-muted-foreground">
          {problem ??
            (losing > 0
              ? `${plural(losing, "question")} will have no outcome, because you deleted theirs.`
              : owned.length > 0
                ? `${plural(owned.length, "question")} ${owned.length === 1 ? "belongs" : "belong"} to them. They keep their outcome when you change the words.`
                : "No question belongs to them yet.")}
        </p>
        <Button
          type="submit"
          disabled={!!problem || save.isPending}
          className="mt-4 w-full"
        >
          Save
        </Button>
      </Panel>
    </form>
  );
}
