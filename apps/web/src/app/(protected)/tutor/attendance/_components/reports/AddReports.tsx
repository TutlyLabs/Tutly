"use client";

import { useEffect, useMemo, useState } from "react";

import { api } from "@/trpc/react";
import { Progress } from "@tutly/ui/progress";

import { ClassesStep, type PlacedFile } from "./ClassesStep";
import { NamesError, NamesStep, type SaveState } from "./NamesStep";
import { readFiles } from "./read-files";
import { StepHead, Steps } from "./Steps";
import {
  plural,
  PRESENT_FROM,
  type StaffClass,
  type StaffCourse,
} from "./types";
import {
  linesPerClass,
  matchClass,
  nameKey,
  placeFile,
  toSave,
  withAnswers,
  type Answers,
  type Choice,
  type ClassLines,
  type ClassReport,
  type CourseContext,
  type ReportFile,
} from "./upload";

export interface SavedReports {
  classes: number;
  present: number;
  openNames: number;
}

interface AddReportsProps {
  files: readonly File[];
  /** When staff chose the class first. */
  classId?: string;
  classes: readonly StaffClass[];
  courses: readonly StaffCourse[];
  onSaved: (saved: SavedReports) => void;
}

const NOT_SAVING: SaveState = {
  saved: 0,
  isSaving: false,
  failed: new Map(),
};

function Working({
  step,
  title,
  done,
  total,
}: {
  step: number;
  title: string;
  done: number;
  total: number;
}) {
  return (
    <div role="status">
      <Steps now={step} />
      <StepHead title={title}>
        <p className="text-muted-foreground mt-1">
          {done} of {total}
        </p>
      </StepHead>
      <Progress value={done} max={total} label={title} className="max-w-md" />
    </div>
  );
}

/** Everything the matching needs, for the courses of the chosen classes. */
function useContexts(courseIds: readonly string[], isOn: boolean) {
  const queries = api.useQueries((t) =>
    courseIds.map((courseId) =>
      t.attendances.uploadContext({ courseId }, { enabled: isOn }),
    ),
  );
  // New objects come with every render, new answers only with a new time.
  const version = queries.map(({ dataUpdatedAt }) => dataUpdatedAt).join();
  const contexts = useMemo(
    () =>
      new Map(
        courseIds.flatMap((id, index): [string, CourseContext][] => {
          const context = queries[index]?.data;
          return context ? [[id, context]] : [];
        }),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [courseIds, version],
  );
  return {
    contexts,
    presentFrom: queries.find(({ data }) => data)?.data?.presentFrom,
    isError: queries.some(({ isError }) => isError),
    retry: () => queries.forEach((query) => void query.refetch()),
  };
}

/** Class by class, so that the page stays alive with many reports. */
function useMatched(
  groups: readonly ClassLines[],
  contexts: ReadonlyMap<string, CourseContext>,
  isOn: boolean,
) {
  const [state, setState] = useState<{
    reports: ClassReport[];
    of: readonly ClassLines[] | null;
  }>({ reports: [], of: null });
  const isReady =
    isOn && groups.every(({ courseId }) => contexts.has(courseId));

  useEffect(() => {
    if (!isReady) return;
    let isStopped = false;
    void (async () => {
      const reports: ClassReport[] = [];
      for (const group of groups) {
        await new Promise((resolve) => setTimeout(resolve));
        if (isStopped) return;
        reports.push(matchClass(group, contexts.get(group.courseId)!));
        setState({ reports: [...reports], of: groups });
      }
    })();
    return () => {
      isStopped = true;
    };
  }, [groups, contexts, isReady]);

  const reports = state.of === groups ? state.reports : [];
  return { reports, isDone: reports.length === groups.length };
}

export function AddReports({
  files,
  classId,
  classes,
  courses,
  onSaved,
}: AddReportsProps) {
  const [read, setRead] = useState<ReportFile[] | null>(null);
  const [readCount, setReadCount] = useState(0);
  const [choices, setChoices] = useState<ReadonlyMap<string, Choice>>(
    new Map(),
  );
  const [isNaming, setIsNaming] = useState(false);
  const [answers, setAnswers] = useState<Answers>(new Map());
  const [typedFrom, setTypedFrom] = useState<number | null>(null);
  const [save, setSave] = useState(NOT_SAVING);

  useEffect(() => {
    let isStopped = false;
    void readFiles(files, (done) => {
      if (!isStopped) setReadCount(done);
    }).then((found) => {
      if (!isStopped) setRead(found);
    });
    return () => {
      isStopped = true;
    };
  }, [files]);

  // Nothing is stored before Save, so closing the tab would lose the answers.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const placed = useMemo(
    () =>
      (read ?? []).map((file): PlacedFile => {
        const first: Choice | undefined = classId ? { classId } : undefined;
        return {
          file,
          place: placeFile(file, classes, choices.get(file.id) ?? first),
          asked: placeFile(file, classes, first).is !== "PLACED",
        };
      }),
    [read, classes, choices, classId],
  );
  const groups = useMemo(
    () => linesPerClass(placed, classes),
    [placed, classes],
  );
  const courseIds = useMemo(
    () => [...new Set(groups.map(({ courseId }) => courseId))].sort(),
    [groups],
  );
  // One file with a known class needs no first step.
  const isClear =
    placed.length === 1 && !placed[0]!.asked && choices.size === 0;
  const isSecondStep = isNaming || isClear;

  const context = useContexts(courseIds, read !== null);
  const matched = useMatched(groups, context.contexts, isSecondStep);
  const presentFrom = typedFrom ?? context.presentFrom ?? PRESENT_FROM.usual;

  const saveReport = api.attendances.saveReport.useMutation({
    onError: () => undefined,
  });
  const utils = api.useUtils();

  const saveAll = async () => {
    const waiting = matched.reports.filter(
      ({ classId: id }) => save.failed.size === 0 || save.failed.has(id),
    );
    const failed = new Map<string, string>();
    const before = matched.reports.length - waiting.length;
    let present = 0;
    let done = before;
    const openNames = new Set<string>();
    setSave({ saved: before, isSaving: true, failed: new Map() });
    for (const report of waiting) {
      try {
        const saved = await saveReport.mutateAsync(
          toSave(withAnswers(report, answers), presentFrom, answers),
        );
        present += saved.present;
        done += 1;
        for (const { name } of saved.open) openNames.add(nameKey(name));
      } catch (error) {
        failed.set(
          report.classId,
          error instanceof Error ? error.message : "No answer",
        );
      }
      setSave({ saved: done, isSaving: true, failed: new Map() });
    }
    setSave({ saved: done, isSaving: false, failed });
    await Promise.all([
      utils.attendances.invalidate(),
      utils.menu.staff.invalidate(),
    ]);
    if (failed.size === 0)
      onSaved({ classes: done, present, openNames: openNames.size });
  };

  if (!read)
    return (
      <Working
        step={0}
        title={`Reading ${plural(files.length, "report")}`}
        done={readCount}
        total={files.length}
      />
    );
  if (!isSecondStep)
    return (
      <ClassesStep
        files={placed}
        classes={classes}
        courses={courses}
        onChoose={(fileId, choice) =>
          setChoices((now) => {
            const next = new Map(now);
            if (choice) next.set(fileId, choice);
            else next.delete(fileId);
            return next;
          })
        }
        onNext={() => setIsNaming(true)}
      />
    );
  if (context.isError) return <NamesError onRetry={context.retry} />;
  if (!matched.isDone)
    return (
      <Working
        step={1}
        title="Finding your students"
        done={matched.reports.length}
        total={groups.length}
      />
    );
  return (
    <NamesStep
      reports={matched.reports}
      contexts={context.contexts}
      classes={classes}
      courses={courses}
      answers={answers}
      onAnswer={(key, username) =>
        setAnswers((now) => {
          const next = new Map(now);
          if (username === undefined) next.delete(key);
          else next.set(key, username);
          return next;
        })
      }
      presentFrom={presentFrom}
      onPresentFrom={setTypedFrom}
      single={files.length === 1}
      save={save}
      onSave={() => void saveAll()}
    />
  );
}
