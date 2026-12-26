"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Check, Plus, X } from "lucide-react";

import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Row, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";
import {
  countBlanks,
  QUESTION_KINDS,
  QUESTION_LIMITS,
  type QuestionKind,
} from "@tutly/utils/papers";

import type { QuestionDraft } from "./question-form";
import type { NewQuestion } from "@tutly/utils/papers/import";
import { MarksField } from "./MarksField";
import { draftOf, emptyDraft, oneMore, readDraft } from "./question-form";
import { KIND_WORDS } from "./test-form";

type Stored = RouterOutputs["questions"]["get"];
type Kind = QuestionKind | "EXERCISE";

export interface SavedQuestion {
  id: string;
  points: number;
  kind: Kind;
  text: string;
}

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="text-muted-foreground text-small mt-1.5">{children}</p>
);

const REMOVE =
  "text-muted-foreground hover:text-foreground grid size-9 shrink-0 cursor-pointer place-items-center rounded-full [&_svg]:size-4";

type Change = (changes: Partial<QuestionDraft>) => void;

function Options({ draft, change }: { draft: QuestionDraft; change: Change }) {
  const { options, kind } = draft;
  const isOne = kind === "SINGLE_CHOICE";
  const set = (id: string, next: Partial<(typeof options)[number]>) =>
    change({
      options: options.map((option) =>
        option.id === id
          ? { ...option, ...next }
          : // With one right answer the others give way.
            isOne && next.isRight
            ? { ...option, isRight: false }
            : option,
      ),
    });
  return (
    <fieldset>
      <legend className="mb-2 text-[0.90625rem] font-semibold">
        Options, with a tick on what is right
      </legend>
      <ul className="grid gap-2">
        {options.map((option, index) => (
          <li key={option.id} className="flex items-center gap-2">
            <button
              type="button"
              role={isOne ? "radio" : "checkbox"}
              aria-checked={option.isRight}
              aria-label={`Option ${index + 1} is right`}
              onClick={() =>
                set(option.id, { isRight: isOne ? true : !option.isRight })
              }
              className={cn(
                "grid size-7 shrink-0 cursor-pointer place-items-center transition-colors duration-150",
                isOne ? "rounded-full" : "rounded-lg",
                option.isRight
                  ? "bg-primary text-primary-foreground"
                  : "inset-ring-input inset-ring-[1.5px]",
              )}
            >
              {option.isRight && <Check className="size-4 stroke-3" />}
            </button>
            <Input
              value={option.text}
              aria-label={`Option ${index + 1}`}
              placeholder={`Option ${index + 1}`}
              maxLength={QUESTION_LIMITS.option}
              autoComplete="off"
              onChange={(event) =>
                set(option.id, { text: event.currentTarget.value })
              }
            />
            <button
              type="button"
              aria-label={`Take option ${index + 1} out`}
              disabled={options.length <= 2}
              onClick={() =>
                change({
                  options: options.filter(({ id }) => id !== option.id),
                })
              }
              className={cn(REMOVE, "disabled:invisible")}
            >
              <X />
            </button>
          </li>
        ))}
      </ul>
      {options.length < QUESTION_LIMITS.options && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-2.5"
          onClick={() => change({ options: [...options, oneMore.option()] })}
        >
          <Plus />
          One more
        </Button>
      )}
    </fieldset>
  );
}

function Blanks({ draft, change }: { draft: QuestionDraft; change: Change }) {
  const count = countBlanks(draft.text);
  if (count === 0)
    return (
      <Note>
        Write three underscores where a word is missing: “A stack is last in,
        ___ out.”
      </Note>
    );
  return (
    <fieldset>
      <legend className="mb-2 text-[0.90625rem] font-semibold">
        {count === 1 ? "The missing word" : "The missing words, in order"}
      </legend>
      <ul className="grid gap-2">
        {Array.from({ length: count }, (_, place) => (
          <li key={place}>
            <Input
              value={draft.words[place] ?? ""}
              aria-label={`Blank ${place + 1}`}
              placeholder={count === 1 ? "first" : `Blank ${place + 1}`}
              autoComplete="off"
              onChange={(event) => {
                const { value } = event.currentTarget;
                change({
                  words: Array.from({ length: count }, (_, other) =>
                    other === place ? value : (draft.words[other] ?? ""),
                  ),
                });
              }}
            />
          </li>
        ))}
      </ul>
      <Note>
        Several are right: “colour | color”. A number that may be a little off:
        “9.8 ± 0.1”. Small and capital letters do not matter.
      </Note>
    </fieldset>
  );
}

function Pairs({ draft, change }: { draft: QuestionDraft; change: Change }) {
  const { pairs } = draft;
  const set = (at: number, next: Partial<(typeof pairs)[number]>) =>
    change({
      pairs: pairs.map((pair, index) =>
        index === at ? { ...pair, ...next } : pair,
      ),
    });
  return (
    <fieldset>
      <legend className="mb-2 text-[0.90625rem] font-semibold">
        What belongs together
      </legend>
      <ul className="grid gap-2">
        {pairs.map((pair, index) => (
          <li
            key={pair.leftId}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] gap-2"
          >
            <Input
              value={pair.left}
              aria-label={`Left ${index + 1}`}
              autoComplete="off"
              onChange={(event) =>
                set(index, { left: event.currentTarget.value })
              }
            />
            <Input
              value={pair.right}
              aria-label={`Right ${index + 1}`}
              autoComplete="off"
              onChange={(event) =>
                set(index, { right: event.currentTarget.value })
              }
            />
            <button
              type="button"
              aria-label={`Take pair ${index + 1} out`}
              disabled={pairs.length <= 2}
              onClick={() =>
                change({ pairs: pairs.filter((_, place) => place !== index) })
              }
              className={cn(REMOVE, "disabled:invisible")}
            >
              <X />
            </button>
          </li>
        ))}
      </ul>
      {pairs.length < QUESTION_LIMITS.pairs && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-2.5"
          onClick={() => change({ pairs: [...pairs, oneMore.pair()] })}
        >
          <Plus />
          One more
        </Button>
      )}
      <Note>
        Students get the right side in another order. A line with only a right
        side is there to make it harder.
      </Note>
    </fieldset>
  );
}

function Output({ draft, change }: { draft: QuestionDraft; change: Change }) {
  const id = useId();
  return (
    <>
      <div>
        <Label htmlFor={`${id}-code`}>Code</Label>
        <Textarea
          id={`${id}-code`}
          value={draft.code}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => change({ code: event.currentTarget.value })}
          className="mt-2 min-h-28 font-mono text-[0.90625rem]!"
        />
      </div>
      <div>
        <Label htmlFor={`${id}-output`}>What it prints</Label>
        <Textarea
          id={`${id}-output`}
          value={draft.output}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => change({ output: event.currentTarget.value })}
          className="mt-2 min-h-11 font-mono text-[0.90625rem]!"
        />
      </div>
    </>
  );
}

function FreeText({ draft, change }: { draft: QuestionDraft; change: Change }) {
  const id = useId();
  return (
    <>
      <div>
        <Label htmlFor={`${id}-sample`}>A good answer</Label>
        <Textarea
          id={`${id}-sample`}
          value={draft.sample}
          placeholder="It stands beside the answers while you read them"
          onChange={(event) => change({ sample: event.currentTarget.value })}
          className="mt-2"
        />
      </div>
      <div>
        <Label htmlFor={`${id}-words`}>At most so many words</Label>
        <Input
          id={`${id}-words`}
          inputMode="numeric"
          autoComplete="off"
          value={draft.maxWords}
          placeholder="As many as they like"
          onChange={(event) => change({ maxWords: event.currentTarget.value })}
          className="mt-2"
        />
      </div>
    </>
  );
}

const HOW: Record<
  QuestionKind,
  (props: { draft: QuestionDraft; change: Change }) => React.ReactNode
> = {
  SINGLE_CHOICE: Options,
  MULTIPLE_CHOICE: Options,
  BLANKS: Blanks,
  MATCH: Pairs,
  OUTPUT: Output,
  TEXT: FreeText,
};

/** An exercise is copied into the test, so the original stays as it is. */
function Exercises({
  courseId,
  onChoose,
}: {
  courseId: string;
  onChoose: (exercise: { id: string; title: string }) => void;
}) {
  const { data, isError, refetch } = api.exercises.own.useQuery({ search: "" });
  return (
    <div>
      {isError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : !data ? (
        <Skeleton className="rounded-box h-40" />
      ) : data.length === 0 ? (
        <p className="text-muted-foreground">
          You have no coding exercise yet. Write one first, then it can be
          chosen here.
        </p>
      ) : (
        <Rows className="max-h-80 overflow-y-auto">
          {data.map(({ id, title, course }) => (
            <Row
              key={id}
              title={title}
              facts={course?.title}
              className="py-2.5"
            >
              <Button
                size="sm"
                variant="secondary"
                aria-label={`Take ${title}`}
                onClick={() => onChoose({ id, title })}
              >
                Take it
              </Button>
            </Row>
          ))}
        </Rows>
      )}
      <Button asChild variant="secondary" className="mt-4 w-full">
        <Link href={`/exercises/edit?courseId=${courseId}`} target="_blank">
          <Plus />
          Write a new exercise
        </Link>
      </Button>
    </div>
  );
}

interface DialogProps {
  /** A question that was read from a file, but is not complete. */
  start?: NewQuestion;
  /** Suggested for a new question. */
  points?: number;
  topic?: string;
  onClose: () => void;
  onSaved: (question: SavedQuestion) => void;
  /** Only inside a test, which gets a copy of the exercise. */
  exercises?: {
    courseId: string;
    onChoose: (exercise: { id: string; title: string }) => void;
  };
}

function QuestionForm({
  stored,
  start,
  points: firstPoints = start?.points ?? 100,
  topic: firstTopic = start?.topic ?? "",
  exercises,
  onClose,
  onSaved,
}: DialogProps & { stored?: Stored }) {
  const id = useId();
  const [draft, setDraft] = useState<QuestionDraft>(() =>
    stored || start
      ? draftOf((stored ?? start)!.content)
      : emptyDraft("SINGLE_CHOICE"),
  );
  const [isExercise, setIsExercise] = useState(false);
  const [points, setPoints] = useState<number | null>(
    stored?.points ?? firstPoints,
  );
  const [topic, setTopic] = useState(stored?.topic ?? firstTopic);
  const [hasTried, setHasTried] = useState(false);
  const [answeredIn, setAnsweredIn] = useState<string[]>([]);
  const change: Change = (changes) => {
    setDraft({ ...draft, ...changes });
    setAnsweredIn([]);
  };
  const utils = api.useUtils();
  const save = api.questions.save.useMutation({
    onSuccess: () => void utils.questions.invalidate(),
  });
  const { content, problems } = readDraft(draft, stored?.content);
  const kinds: Kind[] = [
    ...QUESTION_KINDS,
    ...(exercises ? ["EXERCISE" as const] : []),
  ];

  const submit = async (mode?: "fix" | "copy") => {
    setHasTried(true);
    if (problems.length > 0 || !points) return;
    try {
      const saved = await save.mutateAsync({
        ...(stored && {
          id: stored.id,
          subject: stored.subject,
          difficulty: stored.difficulty,
          outcome: stored.outcome,
          level: stored.level,
          isShared: stored.isShared,
        }),
        content,
        points,
        topic: topic.trim() || null,
        mode,
      });
      if (saved.state === "ANSWERED") {
        setAnsweredIn(saved.tests.map(({ title }) => title));
        return;
      }
      toast.saved("question", {
        detail:
          saved.recount.length > 0
            ? "Open the results and count again"
            : undefined,
      });
      onSaved({ id: saved.id, points, kind: content.kind, text: content.text });
    } catch (error) {
      toast.failed("save the question", error);
    }
  };

  const How = HOW[draft.kind];
  return (
    <>
      {!stored && (
        <TabRow<Kind>
          quiet
          label="Kind of question"
          value={isExercise ? "EXERCISE" : draft.kind}
          tabs={kinds.map((kind) => ({ name: kind, label: KIND_WORDS[kind] }))}
          onChange={(kind) => {
            setIsExercise(kind === "EXERCISE");
            if (kind !== "EXERCISE") change({ kind });
          }}
        />
      )}
      {isExercise && exercises ? (
        <Exercises {...exercises} />
      ) : (
        <form
          id={id}
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="grid gap-5"
        >
          <div>
            <Label htmlFor={`${id}-text`}>Question</Label>
            <Textarea
              id={`${id}-text`}
              value={draft.text}
              maxLength={QUESTION_LIMITS.text}
              onChange={(event) => change({ text: event.currentTarget.value })}
              className="mt-2"
            />
          </div>
          <How draft={draft} change={change} />
          <div>
            <Label htmlFor={`${id}-why`}>Why it is right</Label>
            <Textarea
              id={`${id}-why`}
              value={draft.explanation}
              placeholder="Students read it when you show the answers"
              maxLength={QUESTION_LIMITS.explanation}
              onChange={(event) =>
                change({ explanation: event.currentTarget.value })
              }
              className="mt-2"
            />
          </div>
          <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
            <div>
              <Label htmlFor={`${id}-points`}>Marks</Label>
              <MarksField
                id={`${id}-points`}
                value={points}
                onChange={setPoints}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor={`${id}-topic`}>Topic</Label>
              <Input
                id={`${id}-topic`}
                value={topic}
                maxLength={120}
                autoComplete="off"
                placeholder="To find it again"
                onChange={(event) => setTopic(event.currentTarget.value)}
                className="mt-2"
              />
            </div>
          </div>
        </form>
      )}
      {!isExercise && (
        <div>
          {hasTried && (problems.length > 0 || !points) && (
            <p role="alert" className="text-[0.9375rem]">
              {[...problems, ...(points ? [] : ["The marks are missing"])].join(
                ". ",
              )}
              .
            </p>
          )}
          {answeredIn.length > 0 ? (
            <div role="alert">
              <p>
                Students have answered this question in {answeredIn.join(", ")}.
                Correct it there too, then count the marks again in the results.
                Or leave it there and make a new question.
              </p>
              <DialogFooter className="mt-4">
                <Button
                  variant="secondary"
                  disabled={save.isPending}
                  onClick={() => void submit("copy")}
                >
                  Make a new question
                </Button>
                <Button
                  variant="secondary"
                  disabled={save.isPending}
                  onClick={() => void submit("fix")}
                >
                  Correct it there too
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <DialogFooter>
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" form={id} disabled={save.isPending}>
                {stored ? "Save" : "Add the question"}
              </Button>
            </DialogFooter>
          )}
        </div>
      )}
    </>
  );
}

const Loading = () => (
  <div aria-hidden className="grid gap-5">
    <Skeleton className="h-18" />
    <Skeleton className="h-44" />
    <Skeleton className="h-18" />
  </div>
);

function StoredForm({ id, ...props }: DialogProps & { id: string }) {
  const { data, isError, refetch } = api.questions.get.useQuery(
    { id },
    // A new copy would replace what is being typed.
    { staleTime: Infinity, refetchOnWindowFocus: false },
  );
  if (data)
    return (
      <>
        {!data.isMine && (
          <p className="text-muted-foreground">
            {data.author ?? "Somebody else"} wrote it. If you change it, you get
            a copy of your own.
          </p>
        )}
        <QuestionForm {...props} stored={data} />
      </>
    );
  return isError ? <LoadError onRetry={() => void refetch()} /> : <Loading />;
}

/** A new question, or one that is changed. */
export function QuestionDialog({
  questionId,
  ...props
}: DialogProps & { questionId?: string }) {
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle>
            {questionId ? "One question" : "A new question"}
          </DialogTitle>
        </DialogHeader>
        {questionId ? (
          <StoredForm id={questionId} {...props} />
        ) : (
          <QuestionForm {...props} />
        )}
      </DialogContent>
    </Dialog>
  );
}
