"use client";

import { useRouter } from "next/navigation";
import { Copy, Plus, Upload, WandSparkles } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import RichTextEditor from "@/components/editor/LazyRichTextEditor";
import { isRichText, type TextNode } from "@/components/exercise/RichText";
import CodeEditor from "@/components/exercise/CodeEditor";
import { secondsWords } from "@/components/exercise/words";
import { useHeading } from "@/components/shell/heading";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { FileType } from "@tutly/db/browser";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Section } from "@tutly/ui/section";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { type Language, LANGUAGES } from "@tutly/utils/code-run";

import { plainText, takeExamples } from "../_lib/find-examples";
import {
  emptyForm,
  type Form,
  fromStored,
  type Kind,
  newTest,
  placeOf,
  PROGRAM_LANGUAGES,
  readInput,
  type TestRow,
  toExercise,
  toTests,
  whatIsMissing,
  withKind,
  withSolution,
} from "../_lib/form";
import { forgetForm, keepForm, readKeptForm } from "../_lib/kept";
import { useSolution } from "../_lib/use-solution";
import { Choice } from "./Choice";
import { CopyDialog } from "./CopyDialog";
import { EditSkeleton, PAGE } from "./EditSkeleton";
import { AREA, Field, INPUT } from "./Field";
import { FilesDialog } from "./FilesDialog";
import { More } from "./More";
import { SidePanel, useOtherBatches } from "./SidePanel";
import { SignatureField } from "./SignatureField";
import { SuggestDialog } from "./SuggestDialog";
import { TestsTable } from "./TestsTable";
import { TryDialog } from "./TryDialog";

type Stored = RouterOutputs["exercises"]["forEditing"];

export default function EditPage({
  id,
  courseId,
  classId,
  isPractice = false,
}: {
  id: string | null;
  courseId: string | null;
  classId: string | null;
  /** A new one for the list to practise. */
  isPractice?: boolean;
}) {
  const stored = api.exercises.forEditing.useQuery(
    { id: id ?? "" },
    { enabled: id !== null, refetchOnWindowFocus: false, staleTime: 0 },
  );
  const courses = api.staffCourses.list.useQuery();
  useHeading(
    id ? "Edit exercise" : "New exercise",
    isPractice || stored.data?.isOnlyPractice
      ? "/exercises"
      : "/tutor/assignments",
  );
  const failed = id ? stored : courses;
  if (failed.isError)
    return <LoadError onRetry={() => void failed.refetch()} />;
  if (id ? !stored.data || stored.isFetching : !courses.data)
    return <EditSkeleton />;
  const [first] = (courses.data ?? []).filter(({ isOver }) => !isOver);
  return (
    <Editor
      stored={stored.data ?? null}
      courseId={courseId ?? first?.id ?? ""}
      classId={classId}
      isPractice={isPractice}
    />
  );
}

const KINDS: { name: Kind; label: string }[] = [
  { name: "PROGRAM", label: "A program" },
  { name: "FUNCTION", label: "A function" },
  { name: "SQL", label: "SQL" },
];

type Open = "suggest" | "files" | "copy" | "try" | null;

function Editor({
  stored,
  courseId,
  classId,
  isPractice,
}: {
  stored: Stored | null;
  courseId: string;
  classId: string | null;
  isPractice: boolean;
}) {
  const router = useRouter();
  const isNew = stored === null;
  const keepAs = stored?.id ?? "new";
  const [before] = useState(() => (stored ? fromStored(stored) : null));
  const [begun] = useState(() => readKeptForm(keepAs, stored?.updatedAt));
  const [form, setForm] = useState<Form>(() => {
    const start = before ?? emptyForm(courseId, classId);
    const use = isNew && isPractice && { use: "PRACTICE" as const };
    // Where it goes was just chosen, the rest was begun earlier.
    return begun
      ? {
          ...start,
          ...begun,
          ...(isNew && { courseId, ...(classId && { classId }), ...use }),
        }
      : { ...start, ...use };
  });
  const [round, setRound] = useState(0);
  const [also, setAlso] = useState(true);
  const [open, setOpen] = useState<Open>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const isChanged = useRef(false);

  const change = (changes: Partial<Form>) => {
    isChanged.current = true;
    setForm((now) => ({ ...now, ...changes }));
  };
  const replace = (next: Form) => {
    isChanged.current = true;
    setForm(next);
    setRound((now) => now + 1);
  };
  useEffect(() => {
    if (!isChanged.current) return;
    const timer = setTimeout(() => keepForm(keepAs, form), 500);
    return () => clearTimeout(timer);
  }, [form, keepAs]);

  const { states, solution, tryOut, again } = useSolution(form, before);
  const found = useExamples(form, setForm);
  const others = useOtherBatches(form.courseId);
  const missing = whatIsMissing(form, states, solution.problem !== null);

  const changeTests = (tests: (now: TestRow[]) => TestRow[]) => {
    isChanged.current = true;
    setForm((now) => ({ ...now, tests: tests(now.tests) }));
  };
  const addTests = (rows: TestRow[]) =>
    changeTests((now) => [
      ...now.filter(({ input, isTyped }) => input.trim() || isTyped),
      ...rows,
    ]);
  const addTest = () => {
    const row = newTest({
      isHidden: form.tests.some(({ isHidden }) => !isHidden),
    });
    changeTests((now) => [...now, row]);
    setNewKey(row.key);
  };

  const text = () => {
    const rest = form.text && takeExamples(form.text).rest;
    return { details: plainText(rest), detailsJson: rest };
  };
  const { save, isSaving } = useSave({
    id: stored?.id ?? null,
    form,
    others: isNew && also ? others : [],
    build: () => ({ ...text(), tests: toTests(form, states) }),
    checkStarter: async () => {
      const starter = form.starters[form.language];
      const tests = toTests(form, states);
      if (!starter?.trim() || tests.length === 0) return true;
      const result = await tryOut(form.language, starter, tests).catch(
        () => null,
      );
      return !(
        result?.status === "DONE" &&
        result.results.every(({ outcome }) => outcome === "PASSED")
      );
    },
    onSaved: (id) => {
      isChanged.current = false;
      forgetForm(keepAs);
      router.push(`/exercises/solve?id=${id}`);
    },
  });

  const isBlank = !form.title && !plainText(form.text) && !form.solution;
  const points = form.tests.reduce((sum, row) => sum + row.points, 0);
  const counted = states.filter(({ kind }) => kind !== "empty").length;
  const isSql = form.kind === "SQL";

  return (
    <div className={PAGE}>
      <div className="min-w-0">
        {begun && !isBlank && (
          <p className="text-muted-foreground text-small mb-4">
            This goes on from what you began here earlier.{" "}
            <button
              type="button"
              className="text-foreground cursor-pointer font-medium underline underline-offset-3"
              onClick={() => {
                forgetForm(keepAs);
                replace(before ?? emptyForm(courseId, classId));
              }}
            >
              {isNew ? "Start empty" : "Back to what is published"}
            </button>
          </p>
        )}
        <div className="grid gap-5.5">
          <Field label="Name">
            {({ id }) => (
              <Input
                id={id}
                value={form.title}
                maxLength={150}
                placeholder="What is it called?"
                onChange={({ target }) => change({ title: target.value })}
                className={INPUT}
              />
            )}
          </Field>
          <Field label="Text" note={found}>
            {() => (
              <div
                className={`${AREA} overflow-hidden [&>div]:border-0 [&>div]:shadow-none`}
                // The text editor paints itself in the colour of the page.
                style={
                  { "--background": "var(--panel)" } as React.CSSProperties
                }
              >
                <RichTextEditor
                  key={round}
                  compact
                  allowUpload
                  height="min-h-[180px]"
                  initialValue={(form.text ?? "") as never}
                  onChange={(json) => {
                    const value: unknown = json ? JSON.parse(json) : null;
                    change({ text: isRichText(value) ? value : null });
                  }}
                  fileUploadOptions={{
                    fileType: FileType.ATTACHMENT,
                    associatingId: stored?.id ?? form.courseId,
                    allowedExtensions: ["jpeg", "jpg", "png", "gif", "webp"],
                  }}
                />
              </div>
            )}
          </Field>
          <Field
            label="Your solution"
            isProblem={solution.problem !== null}
            note={
              solution.problem ? (
                <>
                  {solution.problem}{" "}
                  {solution.marks.length === 0 && (
                    <button
                      type="button"
                      onClick={again}
                      className="cursor-pointer font-medium underline underline-offset-3"
                    >
                      Try again
                    </button>
                  )}
                </>
              ) : solution.isRunning ? (
                "It is running …"
              ) : solution.timeMs !== null ? (
                `Runs in ${secondsWords(solution.timeMs)}. Students never see it.`
              ) : (
                "It gives the outputs of all tests. Students never see it."
              )
            }
            aside={
              !isSql && (
                <Choice
                  isPlain
                  label="Language of your solution"
                  value={form.language}
                  options={PROGRAM_LANGUAGES.map((language) => ({
                    value: language,
                    label: LANGUAGES[language].name,
                  }))}
                  onChange={(language: Language) => change({ language })}
                />
              )
            }
          >
            {() => (
              <div className={`${AREA} h-60 resize-y overflow-hidden`}>
                <CodeEditor
                  language={form.language}
                  label="Your solution"
                  value={form.solution}
                  marks={solution.marks}
                  size={13.5}
                  onChange={(code) => {
                    isChanged.current = true;
                    setForm((now) => withSolution(now, code));
                  }}
                />
              </div>
            )}
          </Field>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[0.90625rem] font-semibold">
              Students write
            </span>
            <TabRow
              quiet
              label="What students write"
              value={form.kind}
              onChange={(kind) => {
                isChanged.current = true;
                setForm((now) => withKind(now, kind));
              }}
              tabs={KINDS}
            />
          </div>
          {form.kind === "FUNCTION" && form.signature && (
            <SignatureField
              signature={form.signature}
              onChange={(signature) =>
                change({ signature, isKindChosen: true })
              }
            />
          )}
        </div>

        {isBlank && form.tests.length === 0 ? (
          <div className="mt-7">
            <div className="text-muted-foreground text-small flex items-center gap-4">
              <span className="bg-line h-px flex-1" />
              or
              <span className="bg-line h-px flex-1" />
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setOpen("copy")}
              className="mt-4"
            >
              <Copy /> Copy an earlier one
            </Button>
          </div>
        ) : (
          <>
            <Section title="Tests">
              <p className="text-muted-foreground -mt-2">
                {isSql
                  ? "You write the tables, your query gives the answer."
                  : "You write the input, your solution gives the output."}
                {counted > 0 &&
                  ` ${counted} ${counted === 1 ? "test" : "tests"}, ${points} points.`}
              </p>
              <TestsTable
                form={form}
                states={states}
                newKey={newKey}
                onChange={(key, changes) =>
                  changeTests((now) =>
                    now.map((row) =>
                      row.key === key ? { ...row, ...changes } : row,
                    ),
                  )
                }
                onDelete={(key) => {
                  const kept = form.tests;
                  changeTests((now) => now.filter((row) => row.key !== key));
                  toast.deleted("Test", {
                    undo: () => changeTests(() => kept),
                  });
                }}
                onNext={(key) => {
                  const index = form.tests.findIndex((row) => row.key === key);
                  const next = form.tests[index + 1];
                  if (next) setNewKey(next.key);
                  else addTest();
                }}
                onSheet={(key, rows) =>
                  changeTests((now) =>
                    now.flatMap((row) =>
                      row.key === key
                        ? rows.map(({ input, expected }) =>
                            newTest({
                              input,
                              expected,
                              isTyped: expected.trim() !== "",
                              isHidden: row.isHidden,
                            }),
                          )
                        : [row],
                    ),
                  )
                }
              />
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={addTest}>
                  <Plus /> Add a test
                </Button>
                {!isSql && (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!form.solution.trim()}
                      onClick={() => setOpen("suggest")}
                    >
                      <WandSparkles /> Suggest inputs
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setOpen("files")}
                    >
                      <Upload /> From a file
                    </Button>
                  </>
                )}
              </div>
            </Section>
            <More form={form} onChange={change} />
          </>
        )}
      </div>
      <aside>
        <SidePanel
          form={form}
          onChange={change}
          isNew={isNew}
          mayLeaveMarks={!stored?.handedIn || stored.isOnlyPractice}
          also={also}
          onAlso={setAlso}
          missing={missing}
          isSaving={isSaving}
          onSave={() => void save()}
          onTry={
            states.some(({ kind }) => kind === "ready")
              ? () => setOpen("try")
              : undefined
          }
        />
      </aside>

      {open === "suggest" && (
        <SuggestDialog
          form={form}
          tryOut={tryOut}
          onAdd={addTests}
          onClose={() => setOpen(null)}
        />
      )}
      {open === "files" && (
        <FilesDialog onAdd={addTests} onClose={() => setOpen(null)} />
      )}
      {open === "copy" && (
        <CopyDialog
          form={form}
          onCopy={replace}
          onClose={() => setOpen(null)}
        />
      )}
      {open === "try" && (
        <TryDialog
          form={form}
          text={text()}
          states={states}
          tryOut={tryOut}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

/** Turns the examples of the text into tests, each one once. */
function useExamples(
  form: Form,
  setForm: (change: (form: Form) => Form) => void,
): string | undefined {
  const text = useDeferredValue(form.text);
  const examples = useMemo(
    () => (text ? takeExamples(text as TextNode).examples : []),
    [text],
  );
  const taken = useRef(new Set<string>());
  const { kind, signature } = form;
  useEffect(() => {
    const fresh = examples.filter(({ input }) => !taken.current.has(input));
    if (fresh.length === 0) return;
    for (const { input } of fresh) taken.current.add(input);
    setForm((now) => {
      const known = new Set(now.tests.map((row) => plainInput(now, row.input)));
      const added = fresh.filter(
        ({ input }) => !known.has(plainInput(now, input)),
      );
      return added.length === 0
        ? now
        : {
            ...now,
            tests: [
              ...now.tests.filter(({ isHidden }) => !isHidden),
              ...added.map(({ input, expected, note }) =>
                newTest({
                  input,
                  expected,
                  isTyped: true,
                  isHidden: false,
                  hint: note ?? "",
                }),
              ),
              ...now.tests.filter(({ isHidden }) => isHidden),
            ],
          };
    });
  }, [examples, setForm, kind, signature]);

  const count = examples.length;
  if (count === 0) return undefined;
  return count === 1
    ? "One example found. It is a test now, and students see it below the text."
    : `${count} examples found. They are tests now, and students see them below the text.`;
}

const plainInput = (form: Form, input: string) => {
  const read = readInput(form, input);
  return ("input" in read ? read.input : input).trimEnd();
};

interface Batch {
  id: string;
  label: string;
}

function useSave({
  id,
  form,
  others,
  build,
  checkStarter,
  onSaved,
}: {
  id: string | null;
  form: Form;
  others: Batch[];
  build: () => {
    details: string;
    detailsJson: unknown;
    tests: ReturnType<typeof toTests>;
  };
  /** False when the code that students begin with passes already. */
  checkStarter: () => Promise<boolean>;
  onSaved: (id: string) => void;
}) {
  const utils = api.useUtils();
  const keys = useIdempotencyKey();
  const store = api.exercises.save.useMutation({ onError: () => undefined });
  const copy = api.attachments.copyAssignments.useMutation({
    onError: () => undefined,
  });
  const [isSaving, setIsSaving] = useState(false);

  /** Each batch gets it in the class with the same number. */
  const copyTo = async (saved: string) => {
    const intoCourseIds = others.map((batch) => batch.id);
    const options = await utils.attachments.getCopyOptions.fetch({
      fromCourseId: form.courseId,
      intoCourseIds,
    });
    const source = options.assignments.find((item) => item.id === saved);
    const input = {
      fromCourseId: form.courseId,
      into: intoCourseIds.map((courseId) => ({
        courseId,
        assignments: [
          {
            id: saved,
            classId:
              source?.into.find((target) => target.courseId === courseId)
                ?.suggestedClassId ?? null,
          },
        ],
      })),
    };
    await copy.mutateAsync({ ...input, idempotencyKey: keys.keyFor(input) });
  };

  const save = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (!(await checkStarter())) {
        toast.check("The code students start with passes every test already", {
          detail: "Take the answer out under More, Start with.",
        });
        return;
      }
      const input = {
        courseId: form.courseId,
        title: form.title,
        ...build(),
        ...placeOf(form),
        exercise: toExercise(form),
        copyOf: form.copyOf,
      };
      const { id: saved } = await store.mutateAsync({
        ...(id && { id }),
        ...input,
      });
      void utils.exercises.invalidate();
      void utils.assignments.invalidate();
      const names = others.map(({ label }) => label).join(", ");
      try {
        if (input.isOnlyPractice)
          for (const batch of others)
            await store.mutateAsync({ ...input, courseId: batch.id });
        else if (others.length > 0) await copyTo(saved);
        toast.done(
          id
            ? "Exercise saved"
            : names
              ? `Exercise published, also for ${names}`
              : "Exercise published",
        );
      } catch (error) {
        toast.failed(`copy it to ${names}`, error);
      }
      onSaved(saved);
    } catch (error) {
      toast.failed(id ? "save the exercise" : "publish the exercise", error);
    } finally {
      setIsSaving(false);
    }
  };
  return { save, isSaving };
}
