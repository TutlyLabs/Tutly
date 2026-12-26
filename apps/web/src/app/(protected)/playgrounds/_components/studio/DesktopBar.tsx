"use client";

import { Maximize, Settings2, WandSparkles } from "lucide-react";

import { Button } from "@tutly/ui/button";

import { type Studio, StudioBar } from "./StudioBar";

const say = (event: string) => () =>
  window.dispatchEvent(new CustomEvent(event));

const toggleFullscreen = () =>
  void (document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen());

const TOOLS = [
  {
    label: "Tidy up the code",
    icon: WandSparkles,
    run: say("tutly:format-document"),
  },
  { label: "Settings", icon: Settings2, run: say("tutly:open-settings") },
  { label: "Whole screen", icon: Maximize, run: toggleFullscreen },
];

export function DesktopBar({ studio }: { studio: Studio }) {
  return (
    <StudioBar studio={studio}>
      {TOOLS.map(({ label, icon: Icon, run }) => (
        <Button
          key={label}
          variant="ghost"
          size="icon"
          aria-label={label}
          title={label}
          onClick={run}
          className="text-muted-foreground"
        >
          <Icon className="size-4.5" />
        </Button>
      ))}
      {studio.action && <div className="ml-2">{studio.action}</div>}
    </StudioBar>
  );
}
