import type { SubmissionTestRun } from "@tutly/db";
import { runsCourses, worksWithStudents } from "@tutly/auth/roles";

import type { SandpackTemplate } from "./template-policy";
import {
  isHiddenFromStudent,
  isHiddenPath,
  isTestPath,
} from "./template-policy";

type Viewer = {
  role: "INSTRUCTOR" | "MENTOR" | "STUDENT" | "ADMIN" | "SUPER_ADMIN" | string;
  isOwnerOfSubmission: boolean;
};

interface TestResult {
  title: string;
  passed?: boolean;
  /** The test file; older runs only have it at the start of the title. */
  file?: string;
  visibility?: "VISIBLE" | "HIDDEN";
  output?: string;
  error?: string;
  /** The error or output names a hidden file. */
  staffOnlyDetails?: boolean;
}

interface RunSummary {
  results?: TestResult[];
  source?: string;
  /** Set once hidden tests were separated against the template. */
  checkedForStudents?: boolean;
  studentMessage?: string | null;
}

type ProjectableRun = SubmissionTestRun & {
  outputSummary?: unknown;
  jestReport?: unknown;
};

const COULD_NOT_RUN = "The tests could not be run.";

/** What went wrong with the run itself, without a word about the tests. */
const RUN_PROBLEMS = new Set([
  "runner timeout",
  "runner OOM",
  "test run did not complete within in-page timeout",
]);

const toPath = (file: string) => (file.startsWith("/") ? file : `/${file}`);

/**
 * Hides the results of every test file that students cannot open, however it
 * was hidden, and words the error of a failed run for them.
 */
export function separateHiddenTests<T extends TestResult>(
  run: { results?: T[]; errorMessage?: string | null },
  template: SandpackTemplate | null,
) {
  const files = Object.entries(template?.files ?? {});
  const hidden = files
    .filter(([path, file]) => isHiddenFromStudent(path, file))
    .map(([path]) => toPath(path));
  const hiddenTests = hidden.filter(isTestPath);
  const visible = files
    .map(([path]) => toPath(path))
    .filter((path) => !hidden.includes(path));
  // The runner only knows the folder. A result without a known file could then
  // belong to a test that was hidden in another way.
  const isAmbiguous = hiddenTests.some((path) => !isHiddenPath(path));

  const names = [
    ...hidden,
    ...hiddenTests.map((path) => path.slice(path.lastIndexOf("/") + 1)),
  ];
  const namesHiddenFile = (text: string | null | undefined) =>
    Boolean(text) &&
    (/__hidden__/i.test(text!) || names.some((name) => text!.includes(name)));

  const isHidden = ({ visibility, file, title }: T) => {
    if (visibility === "HIDDEN") return true;
    const path = toPath(file ?? title.split(" > ")[0]!);
    if (hidden.includes(path) || isHiddenFromStudent(path, undefined))
      return true;
    return isAmbiguous && !visible.includes(path);
  };

  const { errorMessage } = run;
  const isForStudents =
    hiddenTests.length === 0 ||
    RUN_PROBLEMS.has(errorMessage ?? "") ||
    (!namesHiddenFile(errorMessage) &&
      visible.some((path) => errorMessage?.includes(path)));

  return {
    results: (run.results ?? []).map((result) => ({
      ...result,
      visibility: isHidden(result) ? ("HIDDEN" as const) : ("VISIBLE" as const),
      ...((namesHiddenFile(result.error) || namesHiddenFile(result.output)) && {
        staffOnlyDetails: true,
      }),
    })),
    studentMessage: !errorMessage
      ? null
      : isForStudents
        ? errorMessage
        : COULD_NOT_RUN,
  };
}

/** Runs from before the check need the template to be shown to a student. */
export function isCheckedForStudents(
  run: Pick<ProjectableRun, "outputSummary" | "errorMessage">,
) {
  const summary = (run.outputSummary ?? {}) as RunSummary;
  return (
    summary.checkedForStudents === true ||
    // Reported by the student's own machine, which has no hidden tests.
    summary.source === "visible-agent" ||
    (!summary.results?.length && !run.errorMessage)
  );
}

/** A mentor who takes a course sees their own work as a student does. */
export const isStudentView = ({ role, isOwnerOfSubmission }: Viewer) =>
  isOwnerOfSubmission && !runsCourses(role);

/** `template` is only needed for runs that are not checked yet. */
export function projectTestRunForViewer(
  run: ProjectableRun,
  attachment: { dueDate: Date | null },
  viewer: Viewer,
  template: SandpackTemplate | null = null,
): ProjectableRun {
  if (!isStudentView(viewer)) {
    if (worksWithStudents(viewer.role)) return run;
    return {
      ...run,
      outputSummary: { results: [], hidden: true },
      jestReport: null,
      hiddenPassed: 0,
      hiddenTotal: 0,
      reportArtifactId: null,
      logsArtifactId: null,
    } as unknown as ProjectableRun;
  }

  const summary = (run.outputSummary ?? {}) as RunSummary;
  const isChecked = isCheckedForStudents(run);
  const { results = [], studentMessage = null } = isChecked
    ? summary
    : separateHiddenTests(
        { results: summary.results, errorMessage: run.errorMessage },
        template,
      );
  const visibleOnly = results
    .filter((entry) => entry.visibility !== "HIDDEN")
    .map(({ staffOnlyDetails, ...entry }) =>
      staffOnlyDetails
        ? { ...entry, error: undefined, output: undefined }
        : entry,
    );
  const { visiblePassed, visibleTotal } =
    isChecked || results.length === 0
      ? run
      : {
          visiblePassed: visibleOnly.filter((entry) => entry.passed).length,
          visibleTotal: visibleOnly.length,
        };
  const deadlinePassed = !attachment.dueDate || new Date() > attachment.dueDate;

  return {
    ...run,
    visiblePassed,
    visibleTotal,
    errorMessage: studentMessage,
    jestReport: null,
    hiddenPassed: 0,
    hiddenTotal: 0,
    reportArtifactId: null,
    logsArtifactId: null,
    outputSummary: deadlinePassed
      ? { results: visibleOnly, deadlinePassed: true }
      : {
          results: [],
          deadlinePassed: false,
          aggregateOnly: { visiblePassed, visibleTotal },
        },
  } as unknown as ProjectableRun;
}

export function isDeadlinePassed(dueDate: Date | null | undefined): boolean {
  if (!dueDate) return true;
  return new Date() > dueDate;
}
