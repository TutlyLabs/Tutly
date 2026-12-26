"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { cn } from "@tutly/utils";

export interface PanelTab {
  id: string;
  label: string;
  content: React.ReactNode;
  /** Stays in place once opened, so nothing typed is lost. */
  keeps?: boolean;
}

/** Beside the video. Its height comes from there, the content scrolls inside. */
export function PanelTabs({
  tabs,
  className,
}: {
  /** The first one is open, unless the address says `tab=notes`. */
  tabs: PanelTab[];
  className?: string;
}) {
  const wanted = useSearchParams().get("tab");
  const [chosen, setChosen] = useState(wanted ?? tabs[0]!.id);
  const [opened, setOpened] = useState([chosen]);
  // A tab can go away, such as the chapters of a removed recording.
  const tab = tabs.some(({ id }) => id === chosen) ? chosen : tabs[0]!.id;
  return (
    <section
      data-slot="panel"
      className={cn("bg-panel rounded-panel relative lg:min-h-100", className)}
    >
      <Tabs
        value={tab}
        onValueChange={(next) => {
          setChosen(next);
          if (!opened.includes(next)) setOpened([...opened, next]);
        }}
        className="flex flex-col p-3.5 pb-0 lg:absolute lg:inset-0"
      >
        <TabsList className="!m-0 w-full shrink-0 !overflow-visible !p-0">
          {tabs.map(({ id, label }) => (
            <TabsTrigger
              key={id}
              value={id}
              className={cn(
                "data-[state=active]:!bg-raised data-[state=active]:!text-foreground dark:data-[state=active]:!bg-track flex-1 data-[state=active]:!shadow-[0_1px_2px_#00000014]",
                tabs.length > 3 && "px-2",
              )}
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map(({ id, content, keeps }) => (
          <TabsContent
            key={id}
            value={id}
            forceMount={(keeps && opened.includes(id)) || undefined}
            className="mt-0 flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 pt-4.5 pb-3.5 text-[0.90625rem] *:shrink-0 data-[state=inactive]:hidden"
          >
            {content}
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
