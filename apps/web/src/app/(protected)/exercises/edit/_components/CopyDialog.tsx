"use client";

import { useDeferredValue, useState } from "react";

import { capital } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Row, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";
import { classTitle } from "@tutly/utils/titles";

import { type Form, fromStored, newTest } from "../_lib/form";
import { INPUT } from "./Field";

/** The teacher's own exercises, from every course, to begin with one of them. */
export function CopyDialog({
  form,
  onCopy,
  onClose,
}: {
  form: Form;
  onCopy: (form: Form) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const wanted = useDeferredValue(search.trim());
  const own = api.exercises.own.useQuery({ search: wanted });
  const utils = api.useUtils();
  const [opening, setOpening] = useState<string | null>(null);

  const copy = async (id: string) => {
    setOpening(id);
    try {
      const stored = await utils.exercises.forEditing.fetch({ id });
      const { courseId, classId } = form;
      const copied = fromStored(stored);
      onCopy({
        ...copied,
        copyOf: id,
        courseId,
        classId,
        dueDay: "",
        // New tests of a new exercise.
        tests: copied.tests.map((test) =>
          newTest({ ...test, id: undefined, key: newTest().key }),
        ),
      });
      onClose();
    } catch (error) {
      toast.failed("copy the exercise", error);
      setOpening(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-[35rem]">
        <DialogHeader>
          <DialogTitle>Copy an earlier one</DialogTitle>
        </DialogHeader>
        <Input
          value={search}
          onChange={({ target }) => setSearch(target.value)}
          placeholder="Search by name"
          aria-label="Search by name"
          className={INPUT}
        />
        <div className="min-h-40 overflow-y-auto">
          {own.isError ? (
            <LoadError onRetry={() => void own.refetch()} />
          ) : !own.data ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : own.data.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center">
              {wanted
                ? "No exercise has this name."
                : "You have not written an exercise yet."}
            </p>
          ) : (
            <Rows>
              {own.data.map((exercise) => (
                <Row
                  key={exercise.id}
                  title={exercise.title}
                  facts={[
                    exercise.course.title,
                    exercise.class && classTitle(exercise.class),
                    `${exercise.tests} ${exercise.tests === 1 ? "test" : "tests"}`,
                    exercise.difficulty &&
                      capital(exercise.difficulty.toLowerCase()),
                  ]}
                >
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={opening !== null}
                    onClick={() => void copy(exercise.id)}
                  >
                    Copy
                  </Button>
                </Row>
              ))}
            </Rows>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
