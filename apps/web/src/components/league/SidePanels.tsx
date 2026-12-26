"use client";

import { api, type RouterOutputs } from "@/trpc/react";
import { Facts, Panel } from "@tutly/ui/panel";
import { Skeleton } from "@tutly/ui/skeleton";
import { addDays } from "@tutly/utils/engagement";

import type { Standing } from "./words";
import {
  awardText,
  gapText,
  movementText,
  ordinal,
  pointsText,
  standingText,
  wayText,
} from "./words";

export function PlacePanel({ standing }: { standing: Standing }) {
  const { me, rows } = standing;
  return (
    <Panel>
      <p className="text-muted-foreground">
        <b className="text-foreground text-title mr-1">{ordinal(me.place)}</b>{" "}
        {movementText(me.movement, rows.length)}
      </p>
      <p className="text-muted-foreground text-small mt-1">
        {gapText(standing)}
      </p>
    </Panel>
  );
}

const SHOWN_AWARDS = 6;

/** Where the points of this week came from. */
export function PointsPanel({
  weekKey,
  points,
  codes,
}: {
  weekKey: string;
  points: number;
  codes: boolean;
}) {
  const { data, isError } = api.engagement.history.useQuery({ limit: 50 });
  if (isError) return null;
  if (!data) return <Skeleton className="rounded-panel h-42" />;
  const week = data.items.filter(
    ({ day }) => day >= weekKey && day < addDays(weekKey, 7),
  );
  const shown = week.slice(0, SHOWN_AWARDS);
  const more = week.length - shown.length;
  return (
    <Panel title={`Your ${pointsText(points)}`}>
      <Facts
        items={shown.map((award) => ({
          name: awardText(award, codes),
          value: award.points > 0 ? `+${award.points}` : award.points,
        }))}
      />
      {more > 0 && (
        <p className="text-muted-foreground text-small mt-1">and {more} more</p>
      )}
    </Panel>
  );
}

type Ways = RouterOutputs["engagement"]["points"]["ways"];

export function WaysPanel({ ways, codes }: { ways: Ways; codes: boolean }) {
  return (
    <Panel title="What brings points">
      <Facts items={ways.map((way) => wayText(way, codes))} />
    </Panel>
  );
}

/** The student's own group beside its own last week, never beside others. */
export function OwnGroupPanel({ courseId }: { courseId: string }) {
  const { data } = api.league.ownGroup.useQuery({ courseId });
  if (!data) return null;
  return (
    <Panel title="Your group">
      <p>
        <b className="font-semibold">{pointsText(data.average)} each.</b>{" "}
        <span className="text-muted-foreground">
          Last week {data.lastWeek}.
        </span>
      </p>
    </Panel>
  );
}

/** One line about the student. The ranking on this page is the week. */
export function CoursePanel({
  courseId,
  ways,
}: {
  courseId: string;
  ways: Ways;
}) {
  const { data } = api.league.courseStanding.useQuery({ courseId });
  if (!data) return null;
  const handIn = ways.find((way) => way.kind === "ASSIGNMENT_SUBMITTED");
  const { fact, next } = standingText(data, handIn?.points ?? null);
  return (
    <Panel title="The whole course">
      <p>
        <b className="font-semibold">{fact}</b>{" "}
        <span className="text-muted-foreground">{next}</span>
      </p>
    </Panel>
  );
}
