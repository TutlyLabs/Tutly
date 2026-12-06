import Image from "next/image";
import { Medal, Trophy } from "lucide-react";

import { Card } from "@tutly/ui/card";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";
import { UserLink } from "@/components/UserLink";

interface RankEntry {
  name: string;
  username: string;
  image: string | null;
  totalPoints: number;
}

const TOP_TONES: Record<number, string> = {
  1: "bg-warning/12 text-warning",
  2: "bg-muted text-muted-foreground",
  3: "bg-chart-3/15 text-chart-3",
};

function RankMark({ rank }: { rank: number }) {
  const tone = TOP_TONES[rank];
  if (!tone) {
    return (
      <span className="text-muted-foreground grid size-8 shrink-0 place-items-center text-sm font-medium tabular-nums">
        {rank}
      </span>
    );
  }
  const Icon = rank === 1 ? Trophy : Medal;
  return (
    <span
      className={cn("grid size-8 shrink-0 place-items-center rounded-lg", tone)}
    >
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">Rank {rank}</span>
    </span>
  );
}

export function RankList({ children }: { children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="text-muted-foreground bg-muted/40 flex items-center gap-3 border-b px-4 py-2.5 text-xs font-medium">
        <span className="w-8 shrink-0 text-center">Rank</span>
        <span className="flex-1">Student</span>
        <span className="shrink-0">Points</span>
      </div>
      <ul className="divide-border divide-y">{children}</ul>
    </Card>
  );
}

export function RankRow({
  entry,
  rank,
  isMe,
}: {
  entry: RankEntry;
  rank: number;
  isMe: boolean;
}) {
  return (
    <li
      aria-current={isMe ? "true" : undefined}
      className={cn(
        "hover:bg-muted/60 relative flex items-center gap-3 px-4 py-3 transition-colors",
        isMe &&
          "bg-primary/5 before:bg-primary before:absolute before:inset-y-0 before:left-0 before:w-0.5",
      )}
    >
      <RankMark rank={rank} />
      <UserLink username={entry.username} className="shrink-0">
        <Image
          src={entry.image || "/placeholder.jpg"}
          alt={entry.name}
          width={36}
          height={36}
          className="bg-muted size-9 rounded-full object-cover"
        />
      </UserLink>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <UserLink username={entry.username} className="min-w-0">
            <p className="text-foreground truncate text-sm font-medium underline-offset-4 hover:underline">
              {entry.name}
            </p>
          </UserLink>
          {isMe && (
            <span className="bg-primary/10 text-primary shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium">
              You
            </span>
          )}
        </div>
        <p className="text-muted-foreground truncate text-xs">
          @{entry.username}
        </p>
      </div>
      <div className="text-foreground shrink-0 font-mono text-sm font-semibold tabular-nums">
        {entry.totalPoints}{" "}
        <span className="text-muted-foreground font-sans text-xs font-normal">
          pts
        </span>
      </div>
    </li>
  );
}

export function RankListSkeleton() {
  return (
    <Card className="divide-border divide-y overflow-hidden">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-4 w-14 shrink-0" />
        </div>
      ))}
    </Card>
  );
}
