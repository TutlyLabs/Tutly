"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

import { buildStaticPage } from "@/lib/static-page";
import { cn } from "@tutly/utils";

import type { Project } from "./types";

const ProjectFrame = dynamic(() => import("./ProjectFrame"), { ssr: false });

const SLOW_MS = 12_000;

/**
 * Runs what a student has written. It has no origin, so it reaches neither
 * Tutly nor the visitor's account, and it cannot open windows.
 */
export function RunProject({
  project,
  title,
  picture = null,
  withDialogs = false,
}: {
  project: Project;
  title: string;
  /** Shows until the project does. */
  picture?: string | null;
  /** For the mentor who marks it: an alert may be a part of the work. */
  withDialogs?: boolean;
}) {
  const isPage = project.template === "static";
  const [isReady, setReady] = useState(isPage);
  const onReady = useCallback(() => setReady(true), []);
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    if (isReady) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [isReady]);
  return (
    <div className="relative isolate size-full bg-white">
      {isPage ? (
        <iframe
          title={title}
          srcDoc={buildStaticPage(project.files)}
          sandbox={`allow-scripts allow-forms${withDialogs ? " allow-modals allow-popups" : ""}`}
          className="size-full"
        />
      ) : (
        <ProjectFrame
          project={project}
          onReady={onReady}
          withDialogs={withDialogs}
        />
      )}
      <div
        aria-hidden={isReady}
        className={cn(
          "bg-background absolute inset-0 z-10 grid place-items-center transition-opacity duration-200",
          isReady && "pointer-events-none opacity-0",
        )}
      >
        {picture ? (
          <img
            src={picture}
            alt=""
            className="size-full object-cover object-top-left"
          />
        ) : (
          <p className="text-muted-foreground flex items-center gap-2.5 px-6 text-center">
            {!isSlow && (
              <Loader2 className="size-4.5 shrink-0 motion-safe:animate-spin" />
            )}
            {isSlow
              ? "This does not start. Reload the page to try again."
              : `Starting ${title}`}
          </p>
        )}
      </div>
    </div>
  );
}
