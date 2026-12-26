"use client";

import { Ellipsis } from "lucide-react";

import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";

import { type Studio, StudioBar } from "./StudioBar";

const say = (event: string) => () =>
  void window.dispatchEvent(new CustomEvent(event));

export const DesktopBar = ({ studio }: { studio: Studio }) => (
  <StudioBar studio={studio}>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="More"
          className="text-muted-foreground"
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={say("tutly:format-document")}>
          Tidy up the code
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={say("tutly:open-settings")}>
          Settings
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {studio.action && <div className="ml-2">{studio.action}</div>}
  </StudioBar>
);
