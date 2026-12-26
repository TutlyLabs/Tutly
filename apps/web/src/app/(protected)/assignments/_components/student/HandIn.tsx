"use client";

import { useState } from "react";
import Link from "next/link";

import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { dayName, dueWords, fullDate } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Panel } from "@tutly/ui/panel";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";
import {
  CODESANDBOX_URL_EXAMPLE,
  isCodeSandboxHost,
  isValidCodeSandboxUrl,
} from "@tutly/utils/codesandbox";

import type { Work } from "./StudentAssignment";
import { GitSubmissionSection } from "../GitSubmissionSection";
import { useOpenWorkspace } from "../WorkspaceSubmissionSection";
import { TestList, type TestLine } from "./Tests";

const DEMO = "https://www.youtube.com/watch?v=KImR86tLwx4";

type Way = "PLAYGROUND" | "SANDBOX" | "LINK" | "GIT" | "WORKSPACE" | null;

const wayOf = ({ mode, hasProject }: Work, hasSandbox: boolean): Way => {
  if (mode === "HTML_CSS_JS") return "PLAYGROUND";
  if (mode === "WORKSPACE" || mode === "GIT") return mode;
  if (mode === "EXTERNAL_LINK") return "LINK";
  return hasProject && hasSandbox ? "SANDBOX" : null;
};

const isElsewhere = (way: Way) => way === "PLAYGROUND" || way === "SANDBOX";

const times = (count: number) =>
  count === 1 ? "once" : `up to ${count} times`;

export function HandInPanel({
  work,
  hasSandbox,
}: {
  work: Work;
  hasSandbox: boolean;
}) {
  const { dueDate, addedAt, testNames, maxAttempts, draftId } = work;
  const due = dueDate && dueWords(dueDate);
  const way = wayOf(work, hasSandbox);
  return (
    <Panel>
      <h2 className="text-[1.375rem] leading-tight font-[650] tracking-[-0.03em]">
        {!due || due.day.startsWith("Was")
          ? "Not handed in"
          : `Due ${dayName(dueDate)}`}
      </h2>
      <p
        className={cn(
          "text-muted-foreground text-[0.90625rem]",
          due?.urgent && "text-danger",
        )}
      >
        {!due
          ? `Added ${fullDate(addedAt)}`
          : due.day.startsWith("Was")
            ? `${due.day}, ${due.detail}. Late is still possible.`
            : due.detail}
      </p>
      {testNames.length > 0 && (
        <div className="border-line mt-3.5 border-t pt-3.5">
          <OwnTests names={testNames} draftId={draftId} />
        </div>
      )}
      <Ways work={work} hasSandbox={hasSandbox} />
      {way && (
        <p className="text-muted-foreground mt-2.5 text-center text-[0.84375rem]">
          {isElsewhere(way)
            ? `You hand in from there, ${times(maxAttempts)}.`
            : `You can hand this in ${times(maxAttempts)}.`}
        </p>
      )}
    </Panel>
  );
}

/** Before the first run only the names, then what passes and what does not. */
function OwnTests({
  names,
  draftId,
}: {
  names: string[];
  draftId: string | null;
}) {
  const { data } = api.testRuns.getForSubmission.useQuery(
    { submissionId: draftId ?? "", limit: 1 },
    { enabled: draftId !== null },
  );
  const run = data?.[0];
  const { results = [] } = (run?.outputSummary ?? {}) as {
    results?: TestLine[];
  };
  return (
    <>
      <h3 className="mb-1 font-semibold">
        {run && run.visibleTotal > 0
          ? `${run.visiblePassed} of ${run.visibleTotal} tests pass`
          : names.length === 1
            ? "One test checks it"
            : `${names.length} tests check it`}
      </h3>
      <TestList
        tests={results.length > 0 ? results : names.map((title) => ({ title }))}
      />
    </>
  );
}

export function TryAgainPanel({
  work,
  left,
  hasSandbox,
}: {
  work: Work;
  left: number;
  hasSandbox: boolean;
}) {
  return (
    <Panel title="Make it better" className="mb-4">
      <p className="text-muted-foreground text-[0.90625rem]">
        You can hand this in {left === 1 ? "once" : `${left} times`} more.
      </p>
      <Ways work={work} hasSandbox={hasSandbox} />
    </Panel>
  );
}

function Ways({ work, hasSandbox }: { work: Work; hasSandbox: boolean }) {
  const way = wayOf(work, hasSandbox);
  return (
    <div className="mt-4">
      {isElsewhere(way) ? (
        <Button asChild className="w-full">
          <Link
            href={`/playgrounds/${way === "SANDBOX" ? "sandbox" : "html-css-js"}?assignmentId=${work.id}`}
            target="_blank"
          >
            Open the playground
          </Link>
        </Button>
      ) : way === "LINK" ? (
        <LinkForm work={work} />
      ) : way === "WORKSPACE" ? (
        <Workspace assignmentId={work.id} />
      ) : way === "GIT" ? (
        <GitSubmissionSection assignment={work} />
      ) : (
        <p className="text-muted-foreground text-[0.90625rem]">
          Your instructor has not opened this for hand-ins yet.
        </p>
      )}
    </div>
  );
}

/** Shape only. The site cannot be asked from the browser. */
function problemWith(link: string) {
  try {
    const { protocol, hostname } = new URL(link);
    if (!/^https?:$/.test(protocol)) return "Start the link with https://";
    if (isCodeSandboxHost(hostname) && !isValidCodeSandboxUrl(link))
      return `Copy the link of the project, for example ${CODESANDBOX_URL_EXAMPLE}`;
    return null;
  } catch {
    return "This is not a complete link. It starts with https://";
  }
}

function LinkForm({ work: { id, maxAttempts, course } }: { work: Work }) {
  const [link, setLink] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const key = useIdempotencyKey();
  const utils = api.useUtils();
  const handIn = api.submissions.submitExternalLink.useMutation({
    onSuccess: () => key.done(),
    onError: ({ message }) => setProblem(message),
    onSettled: () =>
      Promise.all([
        utils.studentWork.invalidate(),
        utils.menu.student.invalidate(),
        utils.home.invalidate(),
      ]),
  });
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const externalLink = link.trim();
        const found = problemWith(externalLink);
        setProblem(found);
        if (found) return;
        handIn.mutate({
          assignmentId: id,
          externalLink,
          maxSubmissions: maxAttempts,
          courseId: course.id,
          idempotencyKey: key.keyFor([id, externalLink]),
        });
      }}
    >
      <label
        htmlFor="work-link"
        className="mb-1.5 block text-[0.90625rem] font-semibold"
      >
        Link to your work
      </label>
      <Input
        id="work-link"
        type="url"
        inputMode="url"
        value={link}
        onChange={(event) => {
          setLink(event.target.value);
          setProblem(null);
        }}
        placeholder="https://codesandbox.io/…"
        aria-invalid={problem !== null}
        aria-describedby={problem ? "work-link-problem" : undefined}
      />
      {problem && (
        <p
          id="work-link-problem"
          role="alert"
          className="text-danger mt-1.5 text-[0.84375rem] break-words"
        >
          {problem}
        </p>
      )}
      <Button
        type="submit"
        className="mt-3 w-full"
        disabled={!link.trim() || handIn.isPending}
      >
        {handIn.isPending ? "Handing in…" : "Hand in"}
      </Button>
      <p className="mt-2.5 text-center text-[0.84375rem]">
        <a
          href={DEMO}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground underline underline-offset-4"
        >
          Watch how it works
        </a>
      </p>
    </form>
  );
}

function Workspace({ assignmentId }: { assignmentId: string }) {
  const { isOpening, openWorkspace } = useOpenWorkspace(assignmentId);
  const command = `npx tutly assignment ${assignmentId}`;
  return (
    <div className="grid gap-2">
      <Button disabled={isOpening} onClick={() => void openWorkspace()}>
        {isOpening ? "Opening…" : "Open in VS Code"}
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          void navigator.clipboard
            .writeText(command)
            .then(() => toast.copied("Command"))
        }
      >
        Copy the command
      </Button>
    </div>
  );
}
