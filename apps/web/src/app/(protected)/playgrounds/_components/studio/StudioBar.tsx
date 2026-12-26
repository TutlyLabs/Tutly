"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useSandpack } from "@codesandbox/sandpack-react";
import { useMemo } from "react";

import { titleOfCode } from "@tutly/utils/title-of-code";

import { DraftStatus } from "../drafts/DraftStatus";
import { ShareButton } from "./ShareButton";

export interface Studio {
  /** Of the assignment, or of the template while the code has no name yet. */
  title: string;
  /** Practice is called what its own page is called. */
  isPractice: boolean;
  back: string;
  /** The one filled button: to hand it in, or to make a copy. */
  action?: React.ReactNode;
  /** Below the title. */
  note?: React.ReactNode;
  /** For somebody who came to look, not to write. */
  isResultFirst?: boolean;
  /** Written by somebody else, so its page opens no windows or dialogs. */
  isClosed?: boolean;
}

/** Over the menu of the app, below its dialogs, and in our own letters. */
export const StudioFrame = ({ children }: { children: React.ReactNode }) => (
  <div className="bg-background text-body fixed inset-0 z-45 flex flex-col font-sans">
    {children}
  </div>
);

export function useStudioTitle({ title, isPractice }: Studio) {
  const { files } = useSandpack().sandpack;
  return useMemo(() => {
    if (!isPractice) return title;
    const code = Object.entries(files).map(([path, file]) => [path, file.code]);
    return titleOfCode(Object.fromEntries(code)) ?? title;
  }, [files, title, isPractice]);
}

/** Back, what it is, and whether it is safe. */
export function StudioBar({
  studio,
  children,
}: {
  studio: Studio;
  children?: React.ReactNode;
}) {
  const title = useStudioTitle(studio);
  return (
    <header className="flex h-13 shrink-0 items-center gap-1 pr-2 pl-1.5 md:h-14 md:pr-4 md:pl-3">
      <Link
        href={studio.back}
        aria-label="Back"
        className="hover:bg-soft grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-150"
      >
        <ChevronLeft className="size-5.5" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[1.0625rem] leading-snug font-semibold tracking-[-0.015em]">
          {title}
        </h1>
        {studio.note && (
          <p className="text-muted-foreground truncate text-[0.8125rem] leading-tight">
            {studio.note}
          </p>
        )}
      </div>
      <DraftStatus projectName={title} isQuiet />
      <ShareButton title={title} />
      {children}
    </header>
  );
}
