import { useId, useState } from "react";

import { useRefresh } from "@/hooks/use-refresh";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { toast } from "@tutly/ui/toast";
import { areRules } from "@tutly/utils/papers";

import type { CourseOutcomes } from "./count";

type Rules = CourseOutcomes["rules"];

const FIELDS = [
  { name: "An answer counts from", of: "of its marks" },
  { name: "Level 1 from", of: "of the students" },
  { name: "Level 2 from", of: "of the students" },
  { name: "Level 3 from", of: "of the students" },
];

export function RulesDialog({
  open,
  onClose,
  ...props
}: {
  courseId: string;
  rules: Rules;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-md">
        <Form {...props} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

function Form({
  courseId,
  rules,
  onClose,
}: {
  courseId: string;
  rules: Rules;
  onClose: () => void;
}) {
  const id = useId();
  const refresh = useRefresh();
  const [texts, setTexts] = useState(() =>
    [rules.answer, ...rules.levels].map(String),
  );
  const [answer = 0, one = 0, two = 0, three = 0] = texts.map(Number);
  const next: Rules = { answer, levels: [one, two, three] };
  const isRight = areRules(next);
  const save = api.outcomes.setRules.useMutation({
    onSuccess: () => {
      toast.saved();
      refresh();
      onClose();
    },
    onError: (error) => toast.failed("save it", error),
  });
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (isRight) save.mutate({ courseId, rules: next });
      }}
    >
      <DialogHeader>
        <DialogTitle>How it is counted</DialogTitle>
        <DialogDescription>
          For this course. All numbers are worked out again.
        </DialogDescription>
      </DialogHeader>
      <ul className="divide-line divide-y">
        {FIELDS.map(({ name, of }, index) => (
          <li key={name} className="flex items-center gap-4 py-3">
            <label htmlFor={`${id}-${index}`} className="min-w-0 flex-1">
              <span className="text-item block">{name}</span>
              <span className="text-muted-foreground text-small block">
                {of}
              </span>
            </label>
            <span className="relative w-24 shrink-0">
              <Input
                id={`${id}-${index}`}
                inputMode="numeric"
                maxLength={3}
                autoComplete="off"
                value={texts[index]}
                onChange={({ currentTarget: { value } }) =>
                  setTexts(
                    texts.map((text, at) =>
                      at === index ? value.replace(/\D/g, "") : text,
                    ),
                  )
                }
                className="pr-8"
              />
              <span
                aria-hidden
                className="text-muted-foreground absolute top-1/2 right-3 -translate-y-1/2"
              >
                %
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p role="status" className="text-muted-foreground text-small">
        {!isRight && "The levels have to go up, from 1 to 100%."}
      </p>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!isRight || save.isPending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
