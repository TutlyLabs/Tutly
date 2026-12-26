import { useId, useState } from "react";

import { useRefresh } from "@/hooks/use-refresh";
import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Label } from "@tutly/ui/label";
import { Panel } from "@tutly/ui/panel";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { OUTCOME_LIMITS, outcomesFrom } from "@tutly/utils/papers";

const EXAMPLE = [
  "Take vital signs and write them down",
  "Recognise pain and describe it with a scale",
  "Care for a wound without infecting it",
].join("\n");

/** The list is written once, most have it in their syllabus. */
export function FirstOutcomes({ courseId }: { courseId: string }) {
  const id = useId();
  const refresh = useRefresh();
  const [text, setText] = useState("");
  const outcomes = outcomesFrom(text);
  const problem = problemWith(outcomes);
  const save = api.outcomes.save.useMutation({
    onSuccess: () => {
      toast.saved(plural(outcomes.length, "outcome"));
      refresh();
    },
    onError: (error) => toast.failed("save the outcomes", error),
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({
          courseId,
          outcomes: outcomes.map((words) => ({ text: words })),
        });
      }}
      className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
    >
      <div>
        <Label htmlFor={`${id}-list`} className="text-base">
          What can students do at the end of this course?
        </Label>
        <Textarea
          id={`${id}-list`}
          value={text}
          placeholder={EXAMPLE}
          aria-describedby={`${id}-hint`}
          aria-invalid={!!problem}
          onChange={(event) => setText(event.currentTarget.value)}
          className="mt-2.5 min-h-48 leading-relaxed"
        />
        <p
          id={`${id}-hint`}
          role="status"
          className="text-muted-foreground text-small mt-2"
        >
          {problem ?? "One per line. You can paste them from the syllabus."}
        </p>
      </div>
      <Panel title="What it is for">
        <p className="text-muted-foreground">
          Each question of a test belongs to one of them. Then this page shows
          how many students reached it, ready for the accreditation.
        </p>
        <Button
          type="submit"
          disabled={outcomes.length === 0 || !!problem || save.isPending}
          className="mt-4 w-full"
        >
          {outcomes.length > 0
            ? `Save ${plural(outcomes.length, "outcome")}`
            : "Save"}
        </Button>
      </Panel>
    </form>
  );
}

/** In words for whoever typed them. */
export function problemWith(outcomes: readonly string[]) {
  if (outcomes.length > OUTCOME_LIMITS.count) {
    return `These are ${outcomes.length}, at most ${OUTCOME_LIMITS.count} are possible.`;
  }
  const long = outcomes.findIndex(
    (words) => words.length > OUTCOME_LIMITS.words,
  );
  return long < 0
    ? null
    : `Number ${long + 1} is too long, at most ${OUTCOME_LIMITS.words} letters are possible.`;
}
