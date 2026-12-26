"use client";

import { useState } from "react";
import { Play } from "lucide-react";

import { Button } from "@tutly/ui/button";

import type { Project } from "./types";
import { RunProject } from "./RunProject";

/**
 * The work at the top of its page. A plain page is there at once. A project
 * with packages is large, so with a picture it waits for a tap.
 */
export function WorkStage({
  project,
  title,
  picture,
}: {
  project: Project;
  title: string;
  picture: string | null;
}) {
  const [isStarted, setStarted] = useState(
    project.template === "static" || !picture,
  );
  if (isStarted)
    return <RunProject project={project} title={title} picture={picture} />;
  return (
    <div className="relative size-full">
      <img
        src={picture ?? undefined}
        alt=""
        className="size-full object-cover object-top-left"
      />
      <Button
        size="lg"
        className="absolute inset-0 m-auto w-fit shadow-(--shadow-float)"
        onClick={() => setStarted(true)}
      >
        <Play className="fill-current" />
        Run it
      </Button>
    </div>
  );
}
