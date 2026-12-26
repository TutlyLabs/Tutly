"use client";

import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Workbench } from "@/components/exercise/Exercise";
import { ExerciseSkeleton } from "@/components/exercise/ExerciseSkeleton";
import type {
  OpenedExercise,
  Preview,
} from "@/components/exercise/use-code-run";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";

import {
  type Form,
  languagesOf,
  type RowState,
  toExercise,
  toTests,
} from "../_lib/form";
import type { useTryOut } from "../_lib/use-solution";

/** The page of a student, filled with what is written here. Nothing is stored. */
export function TryDialog({
  form,
  text,
  states,
  tryOut,
  onClose,
}: {
  form: Form;
  /** As it will be stored. */
  text: { details: string; detailsJson: unknown };
  states: RowState[];
  tryOut: ReturnType<typeof useTryOut>;
  onClose: () => void;
}) {
  const { mutateAsync, isError } = api.exercises.preview.useMutation({
    onError: () => undefined,
  });
  const [opened, setOpened] = useState<OpenedExercise | null>(null);
  const tests = useMemo(() => toTests(form, states), [form, states]);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    mutateAsync({
      courseId: form.courseId,
      title: form.title.trim() || "Without a name",
      ...text,
      maxAttempts: form.maxAttempts,
      exercise: toExercise(form),
      tests,
    }).then(
      (answer) => isCurrent && setOpened(answer),
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
    // Once for each opening: it shows the exercise as it was then.
  }, [tries]);

  const preview = useMemo<Preview>(
    () => ({
      tests: tests.map(({ isHidden, points, hint }) => ({
        isHidden,
        points,
        hint,
      })),
      run: async (language, code, { all, input, say }) => {
        const wanted = tests
          .map((test, index) => ({ ...test, id: String(index) }))
          .filter(({ isHidden }) => all || !isHidden);
        const result = await tryOut(
          language,
          code,
          input === undefined
            ? wanted.map(({ input, expected }) => ({ input, expected }))
            : [{ input }],
          say,
        );
        return (
          result && {
            ...result,
            // They come back by their place in what was sent.
            results: result.results.map((test, index) => ({
              ...test,
              id: input === undefined ? wanted[index]!.id : "own",
            })),
          }
        );
      },
    }),
    [tests, tryOut],
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="flex h-dvh max-w-none flex-col gap-0 rounded-none p-0 sm:max-w-none"
        showCloseButton={false}
        aria-describedby={undefined}
        // Escape closes menus of the editor first.
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <header className="flex h-14 shrink-0 items-center gap-3 pr-4 pl-5 md:h-16 md:pl-6">
          <DialogTitle className="text-[1.0625rem] font-semibold tracking-[-0.015em]">
            As a student sees it
          </DialogTitle>
          <span className="text-muted-foreground text-small max-md:hidden">
            Nothing you do here is stored
          </span>
          <Button variant="secondary" onClick={onClose} className="ml-auto">
            <X /> Close
          </Button>
        </header>
        <div className="min-h-0 flex-1">
          {opened ? (
            <Workbench
              exercise={opened}
              languages={languagesOf(form)}
              preview={preview}
            />
          ) : isError ? (
            <LoadError
              onRetry={() => setTries((now) => now + 1)}
              className="mx-6"
            />
          ) : (
            <ExerciseSkeleton />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
