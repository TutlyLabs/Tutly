"use client";

import { PanelLink } from "@/components/learn/PanelLink";
import { api } from "@/trpc/react";
import { Panel } from "@tutly/ui/panel";
import { BADGES } from "@tutly/utils/engagement";

import { BadgePicture } from "./BadgePicture";

const SHOWN = 3;

/** The latest badges, and the way to all of them. */
export function BadgesPanel() {
  const { data } = api.engagement.badges.useQuery(undefined, {
    staleTime: 60_000,
  });
  if (!data) return null;
  const latest = data.earned.slice(0, SHOWN);
  return (
    <Panel
      title={
        <PanelLink href="/badges">Badges, level {data.level.level}</PanelLink>
      }
    >
      {latest.length > 0 ? (
        <ul className="mt-2 grid grid-cols-3 gap-2 text-center">
          {latest.map(({ id, count }) => (
            <li key={id} className="flex min-w-0 flex-col items-center gap-1">
              <BadgePicture id={id} count={count} size={60} />
              <span className="text-muted-foreground text-[0.78125rem] leading-tight">
                {BADGES[id].name}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">
          Hand in one assignment and your first badge is yours.
        </p>
      )}
    </Panel>
  );
}
