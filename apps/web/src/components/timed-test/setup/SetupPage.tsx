"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Plus, Trash2 } from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { plural } from "@/lib/plural";
import { api } from "@/trpc/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { questionCount } from "@tutly/utils/papers";

import type { Way } from "./PartBlock";
import type { SavedQuestion } from "./QuestionDialog";
import type { Part, Sources, StoredTest, TestForm } from "./test-form";
import { Strip } from "../frame";
import { useTopics } from "./ChooseQuestions";
import { ExtraStudents } from "./ExtraStudents";
import { ALL_TESTS, editTestHref, roomHref, tryTestHref } from "./links";
import { PartBlock } from "./PartBlock";
import { QuestionDialog } from "./QuestionDialog";
import { RulesForm } from "./RulesForm";
import { Summary } from "./Summary";
import {
  addItems,
  allItems,
  firstNumbers,
  formOf,
  missingOf,
  moveTo,
  nameOf,
  newPart,
  newTest,
  sourceOf,
} from "./test-form";
import { useSavedTest } from "./use-saved-test";

const PAGE = "mx-auto max-w-[73.5rem]";
const GRID =
  "lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start lg:gap-10";

export const SetupSkeleton = () => (
  <div aria-hidden className={`${PAGE} ${GRID}`}>
    <div className="grid gap-4">
      <Skeleton className="h-10 w-80 rounded-full" />
      <Skeleton className="mt-3 h-18" />
      {[0, 1, 2, 3].map((row) => (
        <Skeleton key={row} className="h-13" />
      ))}
    </div>
    <Skeleton className="rounded-panel h-72 max-lg:mt-7" />
  </div>
);

const ChooseQuestions = dynamic(
  () => import("./ChooseQuestions").then((all) => all.ChooseQuestions),
  { loading: () => <Skeleton className="rounded-box h-60" /> },
);
const ImportQuestions = dynamic(
  () => import("./ImportQuestions").then((all) => all.ImportQuestions),
  { loading: () => <Skeleton className="rounded-box h-60" /> },
);

/** A new test for a course, or one that is there already. */
export default function SetupPage({
  testId,
  courseId,
}: {
  testId: string | null;
  courseId: string | null;
}) {
  // A new test gets its id while it is open, and nothing is loaded again.
  const [first] = useState({ testId, courseId });
  const { data, isError, refetch, isFetchedAfterMount } =
    api.papers.getTest.useQuery(
      { testId: first.testId ?? "" },
      {
        enabled: Boolean(first.testId),
        staleTime: Infinity,
        refetchOnMount: "always",
        refetchOnWindowFocus: false,
      },
    );
  if (first.testId && (!data || !isFetchedAfterMount))
    return isError ? (
      <LoadError onRetry={() => void refetch()} className={PAGE} />
    ) : (
      <SetupSkeleton />
    );
  return <Setup stored={data} courseId={data?.courseId ?? first.courseId!} />;
}

type Tab = "questions" | "rules" | "students";

function Setup({
  stored,
  courseId,
}: {
  stored?: StoredTest;
  courseId: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const isPlanned = Boolean(stored?.opensAt);
  const started = stored?.started ?? 0;
  const isLocked = started > 0;
  const [first] = useState(() => (stored ? formOf(stored) : newTest()));
  const test = useSavedTest({
    testId: stored?.id,
    courseId,
    first,
    isPlanned,
  });
  const { form, change, saving } = test;
  const { parts } = form.paper;
  const [sources, setSources] = useState<Sources>(stored?.sources ?? {});
  const [tab, setTab] = useState<Tab>("questions");
  const [opened, setOpened] = useState<{ part: string; id?: string }>();
  const [isBusy, setIsBusy] = useState(false);
  const bank = useTopics();
  const around = api.papers.around.useQuery({ courseId });
  const { data: courses } = api.staffCourses.list.useQuery();
  const course =
    stored?.course.title ??
    courses?.find(({ id }) => id === courseId)?.title ??
    "the course";

  const way = params.get("add");
  const target = parts.find(({ id }) => id === params.get("part"));
  const isAdding = (way === "bank" || way === "import") && Boolean(target);
  const here = test.id ? editTestHref(test.id) : ALL_TESTS;
  useHeading(
    isAdding
      ? way === "import"
        ? "Bring in questions"
        : nameOf(parts, parts.indexOf(target!))
      : stored
        ? stored.title
        : "New test",
    isAdding ? here : ALL_TESTS,
  );

  const setParts = (next: Part[]) =>
    change({ paper: { ...form.paper, parts: next } });
  const know = (questions: SavedQuestion[]) =>
    setSources((before) => ({
      ...before,
      ...Object.fromEntries(
        questions.map(({ id, kind, text }) => [id, { kind, text }]),
      ),
    }));
  const add = (partId: string, questions: SavedQuestion[], pick?: number) => {
    know(questions);
    const next = addItems(parts, partId, questions);
    const added = allItems({ parts: next }).length - allItems({ parts }).length;
    setParts(
      pick === undefined
        ? next
        : next.map((part) => {
            const [one] = part.items;
            return part.id === partId && pick < part.items.length && one
              ? {
                  ...part,
                  pick,
                  // Picked at random, all need the same marks.
                  items: part.items.map((item) => ({
                    ...item,
                    points: one.points,
                  })),
                }
              : part;
          }),
    );
    if (added < questions.length)
      toast.check(
        `${plural(questions.length - added, "question")} ${questions.length - added === 1 ? "was" : "were"} in this test already`,
      );
  };

  const run = async (doing: string, work: () => Promise<unknown>) => {
    setIsBusy(true);
    try {
      await work();
    } catch (error) {
      toast.failed(doing, error);
    } finally {
      setIsBusy(false);
    }
  };
  const open = (partId: string, how: Way) => {
    if (how === "new") return setOpened({ part: partId });
    void run("open this", async () => {
      // The page that opens has the address of the test, so it needs one.
      const id = test.id ?? (await test.flush());
      router.push(`${editTestHref(id)}&add=${how}&part=${partId}`);
    });
  };
  const addExercise = api.papers.addExercise.useMutation();
  const takeExercise = (partId: string, exerciseId: string) =>
    run("take this exercise", async () => {
      const testId = test.id ?? (await test.flush());
      await test.inTurn(async () => {
        const { id, title } = await addExercise.mutateAsync({
          testId,
          exerciseId,
        });
        add(partId, [{ id, points: 500, kind: "EXERCISE", text: title }]);
      });
      setOpened(undefined);
    });

  if (isAdding && target)
    return (
      <div className={PAGE}>
        {way === "import" ? (
          <ImportQuestions
            isForTest
            onTaken={(questions) => add(target.id, questions)}
            onDone={() => router.push(here)}
          />
        ) : (
          <ChooseQuestions
            known={new Set(allItems(form.paper).map(sourceOf))}
            canPick={target.items.length === 0}
            onAdd={(questions, pick) => {
              add(target.id, questions, pick);
              router.push(here);
            }}
            onNew={() => {
              setOpened({ part: target.id });
              router.push(here);
            }}
          />
        )}
      </div>
    );

  const missing = missingOf(form);
  const numbers = firstNumbers(parts);
  const students = around.data?.students;
  const tabs = [
    {
      name: "questions" as const,
      label: "Questions",
      count: questionCount(form.paper),
    },
    { name: "rules" as const, label: "Time and rules" },
    {
      name: "students" as const,
      label: "Students",
      count: form.paper.only?.length ?? students?.length,
    },
  ];
  const isDirty = saving !== "saved";
  return (
    <div className={`${PAGE} ${GRID}`}>
      <div className="min-w-0">
        <TabRow
          label="Steps"
          tabs={tabs}
          value={tab}
          onChange={setTab}
          className="mb-6"
        />
        {isLocked && (
          <Strip
            icon={<Lock />}
            className="mt-0 mb-6 w-full max-w-none md:mt-0 md:mb-6 md:w-full"
            action={
              <Button
                asChild
                size="sm"
                variant="secondary"
                className="bg-track"
              >
                <Link href={roomHref(stored!.id)}>Open the room</Link>
              </Button>
            }
          >
            <b>
              {plural(started, "student")} {started === 1 ? "has" : "have"}{" "}
              started.
            </b>{" "}
            The questions cannot change any more, the time still can.
          </Strip>
        )}
        {tab === "questions" && (
          <>
            {!isLocked && (
              <div className="mb-6.5">
                <Label htmlFor="test-name">Name</Label>
                <Input
                  id="test-name"
                  value={form.title}
                  maxLength={200}
                  autoComplete="off"
                  placeholder="Unit test 2"
                  onChange={(event) =>
                    change({ title: event.currentTarget.value })
                  }
                  className="mt-2"
                />
              </div>
            )}
            {parts.map((part, index) => (
              <PartBlock
                key={part.id}
                part={part}
                name={nameOf(parts, index)}
                first={numbers[index]!}
                sources={sources}
                bankSize={bank?.total}
                isOnly={parts.length === 1}
                isLocked={isLocked}
                onChange={(next) =>
                  setParts(
                    parts.map((other) => (other.id === part.id ? next : other)),
                  )
                }
                onMove={(by) => setParts(moveTo(parts, index, index + by))}
                onDelete={() =>
                  setParts(parts.filter(({ id }) => id !== part.id))
                }
                onAdd={(how) => open(part.id, how)}
                onOpen={(id) => setOpened({ part: part.id, id })}
              />
            ))}
            {!isLocked && (
              <Button
                variant="secondary"
                className="mt-5 w-full"
                onClick={() => setParts([...parts, newPart()])}
              >
                <Plus />
                Add a part
              </Button>
            )}
            <div className="mt-8">
              <Label htmlFor="test-details">Something to know before</Label>
              <Textarea
                id="test-details"
                value={form.details}
                maxLength={5_000}
                placeholder="Bring your student card. Calculators are not needed."
                onChange={(event) =>
                  change({ details: event.currentTarget.value })
                }
                className="mt-2"
              />
            </div>
            {!isLocked && test.id && (
              <DeleteTest id={test.id} title={form.title} />
            )}
          </>
        )}
        {tab === "rules" && (
          <RulesForm
            form={form}
            sources={sources}
            network={around.data?.network ?? null}
            onChange={change}
          />
        )}
        {tab === "students" &&
          (students ? (
            <ExtraStudents
              form={form}
              course={course}
              students={students}
              onChange={change}
              onChangeTime={() => setTab("rules")}
            />
          ) : around.isError ? (
            <LoadError onRetry={() => void around.refetch()} />
          ) : (
            <Skeleton className="rounded-box h-60" />
          ))}
      </div>
      <aside className="top-0 max-lg:mt-8 lg:sticky">
        <Summary
          form={form}
          missing={missing}
          note={noteOf({ form, missing, saving, isPlanned, isLocked })}
          onTry={
            allItems(form.paper).length > 0
              ? () =>
                  void run("open the test", async () => {
                    router.push(
                      tryTestHref(
                        isPlanned && test.id ? test.id : await test.flush(),
                      ),
                    );
                  })
              : undefined
          }
        >
          {isPlanned ? (
            <>
              <Button
                disabled={!isDirty || missing.length > 0 || isBusy}
                onClick={() =>
                  void run("save the changes", async () => {
                    await test.plan();
                    toast.saved("test", { detail: "Students see it" });
                  })
                }
              >
                Save the changes
              </Button>
              {!isLocked && (
                <Button
                  variant="secondary"
                  className="bg-track"
                  disabled={isBusy}
                  onClick={() =>
                    void run("take the test back", async () => {
                      await test.makeDraft();
                      toast.done("It is a draft again", {
                        detail: "Students do not see it",
                      });
                      router.push(ALL_TESTS);
                    })
                  }
                >
                  Make it a draft again
                </Button>
              )}
            </>
          ) : (
            <Button
              disabled={missing.length > 0 || isBusy}
              onClick={() =>
                void run("plan the test", async () => {
                  await test.plan();
                  toast.done("The test is planned", {
                    detail: "Students see it",
                  });
                  router.push(ALL_TESTS);
                })
              }
            >
              Plan the test
            </Button>
          )}
        </Summary>
      </aside>
      {opened && (
        <QuestionDialog
          key={opened.id ?? "new"}
          questionId={opened.id}
          exercises={
            opened.id
              ? undefined
              : {
                  courseId,
                  onChoose: ({ id }) => void takeExercise(opened.part, id),
                }
          }
          onClose={() => setOpened(undefined)}
          onSaved={(question) => {
            if (opened.id) {
              know([question]);
              // The question of a colleague became a copy of the own.
              if (question.id !== opened.id)
                setParts(
                  parts.map((part) => ({
                    ...part,
                    items: part.items.map((item) =>
                      item.question === opened.id
                        ? { ...item, question: question.id }
                        : item,
                    ),
                  })),
                );
            } else add(opened.part, [question]);
            setOpened(undefined);
          }}
        />
      )}
    </div>
  );
}

function noteOf({
  form,
  missing,
  saving,
  isPlanned,
  isLocked,
}: {
  form: TestForm;
  missing: string[];
  saving: string;
  isPlanned: boolean;
  isLocked: boolean;
}) {
  if (isPlanned)
    return saving === "saved"
      ? isLocked
        ? "A new time counts for everybody at once."
        : "Students see it already."
      : "Students still see it as it was.";
  if (saving === "failed") return "The last change is not saved.";
  if (missing.length === 0)
    return `${form.paper.only ? "These students" : "Students"} see it at once.`;
  return saving === "saved" ? "It is kept as a draft." : "Saving";
}

function DeleteTest({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const utils = api.useUtils();
  const [isAsking, setIsAsking] = useState(false);
  const remove = api.papers.deleteTest.useMutation({
    onSuccess: () => {
      toast.deleted("test");
      void utils.papers.list.invalidate();
      router.push(ALL_TESTS);
    },
    onError: (error) => toast.failed("delete the test", error),
  });
  return (
    <div className="mt-8">
      <button
        type="button"
        disabled={remove.isPending}
        onClick={() => setIsAsking(true)}
        className="text-muted-foreground hover:text-danger relative flex cursor-pointer items-center gap-2 text-[0.90625rem] font-medium transition-colors duration-150 after:absolute after:-inset-2.5"
      >
        <Trash2 aria-hidden className="size-4.25" />
        Delete this test
      </button>
      <AlertDialog open={isAsking} onOpenChange={setIsAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {title.trim() || "this test"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The questions stay in your questions. The test itself cannot be
              brought back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate({ testId: id })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
