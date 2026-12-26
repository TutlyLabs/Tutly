"use client";

import { useState } from "react";

import { BadgesPanel } from "@/components/badges/BadgesPanel";
import { api } from "@/trpc/react";
import { useCodes } from "@/lib/use-codes";
import { useFeatures } from "@/lib/use-feature";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Section } from "@tutly/ui/section";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";

import type { League as LeagueData } from "./words";
import { HowPointsWork } from "./HowPointsWork";
import { LeagueState, Seats } from "./LeagueState";
import { RankingSettings } from "./RankingSettings";
import { RankTable } from "./RankTable";
import {
  CoursePanel,
  OwnGroupPanel,
  PlacePanel,
  PointsPanel,
  WaysPanel,
} from "./SidePanels";
import {
  endsText,
  inWords,
  movingUpText,
  ordinal,
  pointsText,
  resultText,
  weekText,
} from "./words";
import { Winners } from "./Winners";

/** The week of one student: their league, their points and the weeks before. */
export function League() {
  const { has, courseIn } = useFeatures();
  const codes = useCodes();
  const league = api.league.current.useQuery();
  const [dialog, setDialog] = useState<"points" | "name" | null>(null);
  const hasPoints = has("engagement.points");
  const points = api.engagement.points.useQuery(undefined, {
    enabled: hasPoints,
  });
  const leagueCourse = courseIn("engagement.league");

  if (league.isError)
    return <LoadError onRetry={() => void league.refetch()} />;
  if (!league.data) return <LeagueSkeleton />;
  const { data } = league;
  const isRanked = data.status === "JOINED";

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <LastWeek />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:grid-rows-[auto_1fr]">
        <div>
          {isRanked ? (
            <>
              <Head league={data} onExplain={() => setDialog("points")} />
              <Winners people={data.standing.rows} />
              <div className="mt-4">
                <RankTable
                  people={data.standing.rows.slice(3)}
                  cut={cutOf(data)}
                />
              </div>
            </>
          ) : (
            <Waiting
              league={data}
              bestWeek={points.data?.bestWeek ?? null}
              codes={codes}
              onShowMe={() => setDialog("name")}
            />
          )}
        </div>
        <aside className="flex flex-col gap-4 max-lg:mt-7 lg:row-span-2">
          {isRanked && <PlacePanel standing={data.standing} />}
          {hasPoints && data.points > 0 && (
            <PointsPanel
              weekKey={data.weekKey}
              points={data.points}
              codes={codes}
            />
          )}
          {points.data && !(isRanked && data.points > 0) && (
            <WaysPanel ways={points.data.ways} codes={codes} />
          )}
          {has("engagement.badges") && <BadgesPanel />}
          {leagueCourse && <OwnGroupPanel courseId={leagueCourse} />}
          {leagueCourse && points.data && (
            <CoursePanel courseId={leagueCourse} ways={points.data.ways} />
          )}
          <Button variant="secondary" onClick={() => setDialog("name")}>
            Your name in rankings
          </Button>
        </aside>
        <div>
          <PastWeeks />
        </div>
      </div>
      {dialog === "points" && points.data && (
        <HowPointsWork
          ways={points.data.ways}
          codes={codes}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "name" && <RankingSettings onClose={() => setDialog(null)} />}
    </div>
  );
}

type Ranked = Extract<LeagueData, { status: "JOINED" }>;

const cutOf = ({ standing, nextTier }: Ranked) => {
  const text = movingUpText(standing.movingUp, nextTier);
  return text ? { after: standing.movingUp, text } : null;
};

function Head({
  league,
  onExplain,
}: {
  league: Ranked;
  onExplain: () => void;
}) {
  const { tier, endsAt, standing, nextTier } = league;
  const moving = movingUpText(standing.movingUp, nextTier);
  return (
    <header className="mb-4.5 flex items-center gap-3.5">
      <img
        src={`/figures/league/${tier.name.toLowerCase()}.webp`}
        alt=""
        width={60}
        height={60}
        className="-ml-1.5 size-13 md:size-15"
      />
      <div className="min-w-0 flex-1">
        <h1 className="text-title">{tier.name} league</h1>
        <p className="text-muted-foreground text-small">
          {endsText(endsAt)}
          {moving && ` ${moving}.`}
        </p>
      </div>
      <Button
        variant="secondary"
        className="hidden md:inline-flex"
        onClick={onExplain}
      >
        How points work
      </Button>
    </header>
  );
}

/** Every state without a ranking. It always says what happens next. */
function Waiting({
  league,
  bestWeek,
  codes,
  onShowMe,
}: {
  league: Exclude<LeagueData, { status: "JOINED" }>;
  bestWeek: { weekKey: string; points: number } | null;
  codes: boolean;
  onShowMe: () => void;
}) {
  const tier = league.tier.name;
  switch (league.status) {
    case "NOT_OPEN": {
      const { goodWeeks, neededWeeks, neededPlayers } = league;
      return (
        <LeagueState tier={tier} title="The league has not opened yet">
          <p>
            It opens once {neededPlayers} students of your college earn points
            in {inWords(neededWeeks)} weeks in a row.
            {goodWeeks > 0 && ` ${goodWeeks} of ${neededWeeks} weeks done.`}
          </p>
          <p className="mt-3">
            Your points count already.
            {bestWeek &&
              bestWeek.weekKey < league.weekKey &&
              ` Your best week: ${pointsText(bestWeek.points)}, in the ${weekText(bestWeek.weekKey).replace("Week", "week")}.`}
          </p>
        </LeagueState>
      );
    }
    case "NOT_JOINED":
      return (
        <LeagueState tier={tier} title="Your first points take you in">
          <p>
            Hand in an assignment, or write {codes ? "notes or code" : "notes"}{" "}
            for ten minutes. Then you see your league of this week here.
          </p>
        </LeagueState>
      );
    case "HIDDEN":
      return (
        <LeagueState
          tier={tier}
          title="You are hidden"
          action={
            <Button variant="secondary" onClick={onShowMe}>
              Show me again
            </Button>
          }
        >
          <p>Nobody sees you in a ranking, and you have no place.</p>
        </LeagueState>
      );
    case "PAUSED":
      return (
        <LeagueState tier={tier} title="No league this week">
          <p>
            Your college is closed. The next week starts on Monday, and everyone
            begins at zero.
          </p>
        </LeagueState>
      );
    case "TOO_FEW": {
      const missing = league.needed - league.joined;
      return (
        <LeagueState
          tier={tier}
          title={
            missing === 1
              ? "One more student and the league starts"
              : `${inWords(missing)} more students and the league starts`.replace(
                  /^./,
                  (letter) => letter.toUpperCase(),
                )
          }
        >
          <p>
            It needs {inWords(league.needed)} students with points this week.
          </p>
          <Seats taken={league.joined} needed={league.needed} />
        </LeagueState>
      );
    }
  }
}

/** Last week's result, until the student has seen it. */
function LastWeek() {
  const utils = api.useUtils();
  const { data } = api.league.lastResult.useQuery();
  const { mutate, isPending } = api.league.markResultSeen.useMutation({
    onSuccess: () => utils.league.lastResult.invalidate(),
  });
  if (!data || data.isSeen || isPending) return null;
  const { result } = data;
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel mb-7 flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4"
    >
      {result.place !== null && result.place <= 3 && (
        <img
          src={`/figures/medals/${result.place}.webp`}
          alt=""
          width={44}
          height={44}
        />
      )}
      <div className="min-w-0 flex-1">
        <h2 className="text-item">Last week</h2>
        <p className="text-muted-foreground text-pretty">
          {resultText(result)}
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => mutate({ weekKey: result.weekKey })}
      >
        Close
      </Button>
    </section>
  );
}

const SHOWN_WEEKS = 5;

function PastWeeks() {
  const { data } = api.league.history.useQuery({ limit: SHOWN_WEEKS });
  if (!data || data.items.length === 0) return null;
  return (
    <Section title="Past weeks">
      <Rows>
        {data.items.map((week) => (
          <Row
            key={week.weekKey}
            lead={<RowMark>{week.place ?? "–"}</RowMark>}
            title={weekText(week.weekKey)}
            facts={[
              `${week.tier.name} league`,
              week.place === null
                ? "No place"
                : `${ordinal(week.place)} of ${week.groupSize}`,
              ...(week.movedUpTo ? [`Moved up to ${week.movedUpTo.name}`] : []),
            ]}
          >
            <span className="font-semibold">{pointsText(week.points)}</span>
          </Row>
        ))}
      </Rows>
    </Section>
  );
}

export function LeagueSkeleton() {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      <div className="gap-x-10 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          <div className="mb-4.5 flex items-center gap-3.5">
            <Skeleton className="size-15 rounded-full" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-40 rounded-full" />
              <Skeleton className="h-3.5 w-56 rounded-full" />
            </div>
          </div>
          <Skeleton className="rounded-panel h-59" />
          <Skeleton className="rounded-panel mt-4 h-60" />
        </div>
        <div className="flex flex-col gap-4 max-lg:mt-7">
          <Skeleton className="rounded-panel h-24" />
          <Skeleton className="rounded-panel h-42" />
        </div>
      </div>
    </div>
  );
}
