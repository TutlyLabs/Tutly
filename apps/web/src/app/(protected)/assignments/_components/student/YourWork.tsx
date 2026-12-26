"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { dayName, timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";

import type { Attempt, Work } from "./StudentAssignment";
import { filesOf, type CodeFile } from "../code";
import { CodeBlock } from "@/components/CodeBlock";
import { CodeText } from "../CodeText";

function openAt(
  { mode, hasProject }: Work,
  attempt: Attempt,
  hasSandbox: boolean,
) {
  if (mode === "HTML_CSS_JS")
    return `/playgrounds/html-css-js?submissionId=${attempt.id}`;
  if (mode === "WORKSPACE") return null;
  if (attempt.link) return attempt.link;
  return hasProject && hasSandbox
    ? `/playgrounds/sandbox?submissionId=${attempt.id}`
    : null;
}

export function YourWork({
  work,
  attempt,
  hasSandbox,
}: {
  work: Work;
  attempt: Attempt;
  hasSandbox: boolean;
}) {
  const href = openAt(work, attempt, hasSandbox);
  const hasFiles = href?.startsWith("/playgrounds/") ?? false;
  const { data, isLoading } =
    api.submissions.getSubmissionForPlayground.useQuery(
      { submissionId: attempt.id },
      { enabled: hasFiles, staleTime: Infinity },
    );
  const files = useMemo(() => filesOf(data?.initialFiles), [data]);
  if (!href) return null;
  const at = attempt.handedInAt;
  return (
    <Section
      title="Your work"
      aside={
        <span className="text-muted-foreground text-small font-medium">
          Handed in {dayName(at)}, {timeOfDay(at)}
        </span>
      }
    >
      {isLoading ? (
        <Skeleton className="rounded-box h-64" />
      ) : files.length > 0 ? (
        <Code files={files} href={href} />
      ) : (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 py-2 text-[0.96875rem] font-semibold underline-offset-4 hover:underline"
        >
          <ExternalLink className="size-4.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">
            {attempt.link ?? "Open your work"}
          </span>
        </a>
      )}
    </Section>
  );
}

function Code({ files, href }: { files: CodeFile[]; href: string }) {
  const [chosen, setChosen] = useState(0);
  const file = files[chosen] ?? files[0]!;
  return (
    <div className="rounded-xl bg-[#1a1a1a] text-[#e6e6e6] dark:bg-[#141414]">
      <div className="flex h-11 items-center gap-5 border-b border-[#2c2c2c] px-4.5 text-[0.84375rem]">
        <div
          role="group"
          aria-label="Files"
          className="flex min-w-0 flex-1 gap-5 overflow-x-auto"
        >
          {files.map(({ path, name }, index) => (
            <button
              key={path}
              type="button"
              title={path}
              aria-pressed={file.path === path}
              onClick={() => setChosen(index)}
              className={cn(
                "shrink-0 cursor-pointer py-2.5 transition-colors duration-150 hover:text-white",
                file.path === path
                  ? "font-semibold text-white"
                  : "text-[#a3a3a3]",
              )}
            >
              {name}
            </button>
          ))}
        </div>
        <Link
          href={href}
          target="_blank"
          className="flex shrink-0 items-center gap-1.5 font-[550] hover:text-white"
        >
          <ExternalLink className="size-4" aria-hidden />
          Open
        </Link>
      </div>
      <CodeBlock key={file.path} isDark>
        <pre
          tabIndex={0}
          aria-label={file.name}
          className="max-h-120 overflow-auto px-3.5 py-3.5 font-mono text-[0.71875rem] leading-[1.7] md:px-4.5 md:py-4 md:text-[0.8125rem] pointer-coarse:pr-12"
        >
          <code>
            <CodeText file={file} />
          </code>
        </pre>
      </CodeBlock>
    </div>
  );
}
