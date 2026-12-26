import { Code } from "lucide-react";
import {
  SiCodechef,
  SiCodeforces,
  SiHackerrank,
  SiLeetcode,
} from "react-icons/si";

import { PanelLink } from "@/components/learn/PanelLink";
import { WeekDays } from "@/components/streak/WeekDays";
import { howToTick } from "@/components/streak/words";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Facts, OutOf, Panel } from "@tutly/ui/panel";
import { Skeleton } from "@tutly/ui/skeleton";

/** The days of this week on which the student did something. */
export function ThisWeek({
  explain,
  codes,
  hasCourse,
}: {
  explain: boolean;
  codes: boolean;
  hasCourse?: boolean;
}) {
  const { data, isError } = api.home.week.useQuery();
  if (isError) return null;
  if (!data) return <Skeleton className="rounded-panel h-33" />;
  return (
    <Panel title="This week">
      <WeekDays days={data} />
      {explain && (
        <p className="text-muted-foreground text-small mt-3">
          {howToTick(codes, hasCourse)}
        </p>
      )}
    </Panel>
  );
}

type Totals = RouterOutputs["home"]["student"]["totals"];

export function YourProgress({ totals }: { totals: Totals }) {
  const { handedIn, work, attended, held, average } = totals;
  const facts = [
    work > 0 && {
      name: "Handed in",
      value: <OutOf value={handedIn} of={work} />,
    },
    held > 0 && {
      name: "Attendance",
      value: <OutOf value={attended} of={held} />,
    },
    average !== null && {
      name: "Average mark",
      value: <OutOf value={average} of={10} />,
    },
  ].filter((fact) => fact !== false);
  if (facts.length === 0) return null;
  return (
    <Panel title="Your progress">
      <Facts items={facts} />
    </Panel>
  );
}

const PLATFORMS = [
  { name: "LeetCode", icon: SiLeetcode },
  { name: "CodeChef", icon: SiCodechef },
  { name: "Codeforces", icon: SiCodeforces },
  { name: "HackerRank", icon: SiHackerrank },
  { name: "InterviewBit", icon: Code },
];

export function CodingPlatforms() {
  return (
    <Panel
      title={
        <PanelLink href="/coding-platforms/leaderboard">
          Coding platforms
        </PanelLink>
      }
    >
      <ul className="mt-3 mb-1 flex justify-between">
        {PLATFORMS.map(({ name, icon: Icon }) => (
          <li
            key={name}
            title={name}
            className="grid size-10 place-items-center rounded-[27%] bg-white text-[#17181c]"
          >
            <Icon className="size-5.5" aria-hidden />
            <span className="sr-only">{name}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
