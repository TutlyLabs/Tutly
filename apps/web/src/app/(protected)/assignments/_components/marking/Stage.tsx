"use client";

import { useMemo, useState } from "react";
import {
  Download,
  ExternalLink,
  FileText,
  Monitor,
  RefreshCw,
  Smartphone,
} from "lucide-react";

import ContentPreview from "@/components/ContentPreview";
import { RunProject } from "@/components/portfolio/RunProject";
import { useCan } from "@/lib/permissions/client";
import { api, type RouterOutputs } from "@/trpc/react";
import type { SandpackTemplate } from "@tutly/api/lib/template-policy";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import { CodeText } from "../CodeText";
import { exerciseFile, filesOf, type CodeFile } from "../code";
import { projectFrom } from "./project";
import { webPageOf } from "./web-page";

type Queue = RouterOutputs["marking"]["queue"];
export type QueueItem = Queue["items"][number];
type View = "page" | "code" | "task";

/** The same input for the hand-in on screen and the one loaded ahead. */
export const workInput = (assignmentId: string, submissionId: string) => ({
  assignmentId,
  submissionId,
  compact: true,
});

const isWebPage = (mode: string) => mode === "HTML_CSS_JS";
const isLink = (mode: string) => mode === "EXTERNAL_LINK";
const isExercise = (mode: string) => mode === "CODE";
const hasFiles = ({ mode, hasProject }: Queue["work"]) =>
  isWebPage(mode) ||
  (hasProject && !isLink(mode) && mode !== "WORKSPACE" && mode !== "GIT");

function openAt(work: Queue["work"], item: QueueItem) {
  if (item.link) return item.link;
  if (isExercise(work.mode)) return `/exercises/solve?id=${work.id}`;
  if (isWebPage(work.mode))
    return `/playgrounds/html-css-js?submissionId=${item.id}`;
  return hasFiles(work) ? `/playgrounds/sandbox?submissionId=${item.id}` : null;
}

/** What was handed in: running, as code, and the task it answers. */
export function Stage({
  work,
  item,
}: {
  work: Queue["work"];
  item: QueueItem;
}) {
  const [wanted, setWanted] = useState<View>("page");
  const [isPhone, setPhone] = useState(false);
  const hasPage = !isExercise(work.mode);
  const tabs = [
    ...(hasPage ? [{ name: "page" as const, label: "Page" }] : []),
    ...(hasFiles(work) || !hasPage
      ? [{ name: "code" as const, label: "Code" }]
      : []),
    { name: "task" as const, label: "Task" },
  ];
  const view =
    tabs.find(({ name }) => name === wanted)?.name ??
    (hasPage ? "page" : "code");
  const href = openAt(work, item);
  const sizes = [
    { label: "Wide", icon: Monitor, value: false },
    { label: "Phone", icon: Smartphone, value: true },
  ];
  return (
    <section
      aria-label="The work"
      className="bg-panel md:rounded-panel flex min-h-0 min-w-0 flex-col overflow-hidden max-md:flex-1"
    >
      <div className="flex h-13.5 shrink-0 items-center gap-4 pr-4 pl-2.5">
        <TabRow<View>
          label="Show"
          tabs={tabs}
          value={view}
          onChange={setWanted}
          className="max-md:mr-0"
        />
        {view === "page" && (hasFiles(work) || isLink(work.mode)) && (
          <div
            role="group"
            aria-label="Width"
            className="flex gap-0.5 max-md:hidden"
          >
            {sizes.map(({ label, icon: Icon, value }) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                aria-pressed={isPhone === value}
                onClick={() => setPhone(value)}
                className={cn(
                  "grid h-8 w-9 cursor-pointer place-items-center rounded-full",
                  isPhone === value
                    ? "bg-track text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4.5" />
              </button>
            ))}
          </div>
        )}
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-foreground text-small ml-auto flex shrink-0 items-center gap-1.75 font-medium max-md:hidden"
          >
            <ExternalLink className="size-4" aria-hidden />
            Open in a new tab
          </a>
        )}
      </div>
      <div className="min-h-0 flex-1 px-2.5 pb-2.5">
        {view === "task" ? (
          <div
            data-slot="brief"
            className="bg-background dark:bg-raised h-full overflow-y-auto rounded-xl px-5 py-4 md:px-7 md:py-5"
          >
            {work.details || work.detailsJson ? (
              <ContentPreview
                content={work.details ?? ""}
                jsonContent={work.detailsJson}
              />
            ) : (
              <p className="text-muted-foreground">
                This assignment has no written text.
              </p>
            )}
          </div>
        ) : isLink(work.mode) ? (
          <Frame isPhone={isPhone} title="The page behind the link">
            {{ src: item.link ?? "" }}
          </Frame>
        ) : (
          <Files
            key={item.id}
            work={work}
            item={item}
            view={view}
            isPhone={isPhone}
          />
        )}
      </div>
    </section>
  );
}

/**
 * A page of a student. It may run its scripts, but as a stranger: it cannot
 * reach the account or the storage of whoever marks it.
 */
function Frame({
  title,
  isPhone,
  children: source,
}: {
  title: string;
  isPhone: boolean;
  children: { src: string } | { srcDoc: string };
}) {
  const isOwnSite = "src" in source;
  return (
    <iframe
      {...source}
      title={title}
      // Sites behind a link need their own origin to work at all.
      sandbox={`allow-scripts allow-forms allow-modals allow-popups${
        isOwnSite ? " allow-same-origin" : ""
      }`}
      className={cn(
        "mx-auto block h-full rounded-xl bg-white",
        isPhone ? "w-97.5 max-w-full" : "w-full",
      )}
    />
  );
}

type Evaluate = RouterOutputs["assignments"]["getAssignmentEvaluateData"];

function Files({
  work,
  item,
  view,
  isPhone,
}: {
  work: Queue["work"];
  item: QueueItem;
  view: View;
  isPhone: boolean;
}) {
  const { data, isError, refetch } =
    api.assignments.getAssignmentEvaluateData.useQuery(
      workInput(work.id, item.id),
      { staleTime: 5 * 60_000 },
    );
  const stored: unknown = data?.submission?.data;
  const files = useMemo(
    () => (isExercise(work.mode) ? exerciseFile(stored) : filesOf(stored)),
    [stored, work.mode],
  );
  const page = useMemo(
    () => (isWebPage(work.mode) ? webPageOf(stored) : null),
    [stored, work.mode],
  );
  const template: unknown = (
    data?.assignment as { sandboxTemplate?: unknown } | null | undefined
  )?.sandboxTemplate;
  const project = useMemo(
    () =>
      typeof template === "object" && template !== null
        ? projectFrom(template as SandpackTemplate)
        : null,
    [template],
  );
  if (isError) return <LoadError onRetry={() => void refetch()} />;
  if (!data) return <Skeleton className="size-full rounded-xl" />;
  if (view === "code") return <Code files={files} />;
  if (page !== null)
    return (
      <Frame isPhone={isPhone} title={`The page of ${item.person.name}`}>
        {{ srcDoc: page }}
      </Frame>
    );
  if (hasFiles(work) && project)
    return (
      <div
        className={cn(
          "mx-auto h-full overflow-hidden rounded-xl bg-white",
          isPhone && "w-97.5 max-w-full",
        )}
      >
        <RunProject
          project={project}
          title={`the work of ${item.person.name}`}
          withDialogs
        />
      </div>
    );
  return <NoPage work={work} item={item} submission={data.submission} />;
}

function Code({ files }: { files: CodeFile[] }) {
  const [chosen, setChosen] = useState(0);
  const file = files[chosen] ?? files[0];
  if (!file)
    return <p className="text-muted-foreground p-3">There is no code in it.</p>;
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl bg-[#1a1a1a] text-[#e6e6e6] md:grid md:grid-cols-[10rem_minmax(0,1fr)] dark:bg-[#141414]">
      <ul className="flex shrink-0 gap-1 overflow-x-auto border-[#2c2c2c] p-2 text-[0.84375rem] text-[#a3a3a3] max-md:border-b md:flex-col md:overflow-y-auto md:border-r md:py-3">
        {files.map(({ path, name }, index) => (
          <li key={path} className="shrink-0">
            <button
              type="button"
              title={path}
              aria-pressed={file.path === path}
              onClick={() => setChosen(index)}
              className={cn(
                "flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 hover:text-white",
                file.path === path && "bg-[#2c2c2c] text-white",
              )}
            >
              <FileText className="size-3.75 shrink-0" aria-hidden />
              <span className="truncate">{name}</span>
            </button>
          </li>
        ))}
      </ul>
      <div
        // The code of the next file starts at its top.
        key={file.path}
        tabIndex={0}
        role="region"
        aria-label={file.name}
        className="flex min-h-0 flex-1 overflow-auto py-4 font-mono text-[0.71875rem] leading-[1.75] md:h-full md:text-[0.8125rem]"
      >
        <pre
          aria-hidden
          className="w-9 shrink-0 text-right text-[#a3a3a3]/60 select-none md:w-10.5"
        >
          {file.code
            .split("\n")
            .map((_, index) => index + 1)
            .join("\n")}
        </pre>
        <pre className="px-4">
          <code>
            <CodeText file={file} />
          </code>
        </pre>
      </div>
    </div>
  );
}

/** Repositories and workspaces: nothing to run here, but a way to the work. */
function NoPage({
  work,
  item,
  submission,
}: {
  work: Queue["work"];
  item: QueueItem;
  submission: Evaluate["submission"];
}) {
  const download = api.submissions.getWorkspaceArtifactDownloadUrl.useMutation({
    onSuccess: ({ signedUrl }) => void window.open(signedUrl, "_blank"),
    onError: (error) => toast.failed("get the files", error),
  });
  const canRun = useCan("testRun", "rerun");
  const runAgain = api.testRuns.enqueueOfficial.useMutation({
    onSuccess: () => toast.done("The tests run again"),
    onError: (error) => toast.failed("start the tests", error),
  });
  const artifact = (
    submission?.artifacts as { id: string; kind: string }[] | undefined
  )?.find(({ kind }) => kind === "SUBMISSION");
  return (
    <div className="bg-background dark:bg-raised grid h-full content-center justify-items-center gap-1.5 rounded-xl p-6 text-center">
      <h2 className="text-section">This work has no page to show here</h2>
      <p className="text-muted-foreground max-w-90">
        {work.mode === "WORKSPACE"
          ? "It was made in a workspace. Get the files, or look at the tests."
          : "It was handed in as a project."}
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2.5">
        {artifact && (
          <Button
            variant="secondary"
            disabled={download.isPending}
            onClick={() => download.mutate({ artifactId: artifact.id })}
          >
            <Download />
            Get the files
          </Button>
        )}
        {work.mode === "WORKSPACE" && canRun && (
          <Button
            variant="secondary"
            disabled={runAgain.isPending}
            onClick={() => runAgain.mutate({ submissionId: item.id })}
          >
            <RefreshCw />
            Run the tests again
          </Button>
        )}
        {item.link && (
          <Button asChild variant="secondary">
            <a href={item.link} target="_blank" rel="noopener noreferrer">
              <ExternalLink />
              Open it
            </a>
          </Button>
        )}
      </div>
    </div>
  );
}
