"use client";

import {
  ArrowLeft,
  Maximize,
  Minimize,
  Settings as SettingsIcon,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@tutly/ui/button";

type Props = {
  title: string;
  rightSlot?: React.ReactNode;
};

export default function IDEHeader({ title, rightSlot }: Props) {
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const fn = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fn);
    return () => document.removeEventListener("fullscreenchange", fn);
  }, []);

  const toggleFs = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen();
    } else {
      void document.exitFullscreen();
    }
  };

  return (
    <div className="bg-background flex h-11 shrink-0 items-center justify-between gap-2 border-b px-2 sm:px-3">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="text-muted-foreground hover:text-foreground"
        >
          <Link href="/playgrounds" aria-label="Back to playgrounds">
            <ArrowLeft />
            <span className="hidden sm:inline">Back</span>
          </Link>
        </Button>
        <span className="bg-border hidden h-4 w-px sm:inline-block" />
        <div className="flex min-w-0 items-center gap-2">
          <div className="bg-primary/10 text-primary grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold">
            T
          </div>
          <div className="truncate text-sm font-semibold">{title}</div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {rightSlot}
        <Button
          variant="ghost"
          size="icon"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("tutly:format-document"))
          }
          title="Format document (⌘⇧F)"
          aria-label="Format document"
          className="text-muted-foreground hover:text-foreground size-8"
        >
          <Wand2 />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("tutly:open-settings"))
          }
          title="Editor settings"
          aria-label="Editor settings"
          className="text-muted-foreground hover:text-foreground size-8"
        >
          <SettingsIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleFs}
          title="Toggle fullscreen"
          aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          className="text-muted-foreground hover:text-foreground size-8"
        >
          {fullscreen ? <Minimize /> : <Maximize />}
        </Button>
      </div>
    </div>
  );
}
