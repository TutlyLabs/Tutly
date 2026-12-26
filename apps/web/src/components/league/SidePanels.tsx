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
}: {
  weekKey: string;
  points: number;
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
          name: awardText(award),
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

export function WaysPanel({ ways }: { ways: Ways }) {
  return (
    <Panel title="What brings points">
      <Facts items={ways.map(wayText)} />
    </Panel>
  );
}

/** How the student's mentor group does next to the others, by average. */
export function MentorGroups({ courseId }: { courseId: string }) {
  const { data } = api.league.mentorGroup.useQuery({ courseId });
  if (!data || data.status !== "READY" || data.otherGroups.length === 0)
    return null;
  const groups = [
    { mentor: data.mentor, average: data.average, isMine: true },
    ...data.otherGroups.map((group) => ({ ...group, isMine: false })),
  ].sort((a, b) => b.average - a.average);
  return (
    <Panel title="Mentor groups">
      <p className="text-muted-foreground text-small mb-1.5">
        Average points per student this week.
      </p>
      <Facts
        items={groups.map(({ mentor, average, isMine }) => ({
          name: isMine ? (
            <b className="text-foreground font-semibold">Your group</b>
          ) : (
            mentor.name
          ),
          value: average,
        }))}
      />
    </Panel>
  );
}

/** The best of the whole course. The own place shows only when it is there. */
export function CourseTop({ courseId }: { courseId: string }) {
  const { data } = api.league.courseTop.useQuery({ courseId });
  if (!data || data.status !== "READY") return null;
  const first = data.rows.slice(0, 5);
  const isShown = first.some((row) => row.isMe);
  const own = data.me && data.me.place <= 10 && !isShown ? [data.me] : [];
  return (
    <Panel title="The whole course">
      <p className="text-muted-foreground text-small mb-1.5">
        All points since the course began.
      </p>
      <Facts
        items={[...first, ...own].map((row) => ({
          name: `${row.place}. ${row.isMe ? "You" : row.name}`,
          value: row.points,
        }))}
      />
    </Panel>
  );
}
