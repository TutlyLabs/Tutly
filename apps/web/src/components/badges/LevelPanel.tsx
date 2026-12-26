import type { RouterOutputs } from "@/trpc/react";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

type Level = RouterOutputs["engagement"]["badges"]["level"];

const STAGES = [
  { name: "Bit", from: 1 },
  { name: "Byte", from: 5 },
  { name: "Kilo", from: 10 },
  { name: "Mega", from: 15 },
  { name: "Giga", from: 20 },
  { name: "Tera", from: 25 },
  { name: "Peta", from: 30 },
];

const plural = (points: number) =>
  `${points.toLocaleString("en-IN")} ${points === 1 ? "point" : "points"}`;

/** All points ever earned. They only grow, so a level is never lost. */
export function LevelPanel({
  level: { level, points, startsAt, nextAt },
  user,
}: {
  level: Level;
  user: { id: string; image?: string | null };
}) {
  const within = (points - startsAt) / (nextAt - startsAt);
  const current = STAGES.findLastIndex(({ from }) => level >= from);
  const filled = (index: number) => {
    if (index !== current) return index < current ? 1 : 0;
    const { from } = STAGES[index]!;
    const until = STAGES[index + 1]?.from ?? from + 5;
    return Math.min(1, (level + within - from) / (until - from));
  };
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel grid items-center gap-x-9 gap-y-5 px-5 py-5 md:grid-cols-[17rem_minmax(0,1fr)] md:px-7"
    >
      <div className="flex items-center gap-4">
        <PersonAvatar accountId={user.id} src={user.image} size={64} />
        <div>
          <h2 className="text-title">Level {level}</h2>
          <p className="text-muted-foreground text-small">
            {points > 0
              ? `${plural(points)}, ${nextAt - points}`
              : plural(nextAt)}{" "}
            to level {level + 1}
          </p>
        </div>
      </div>
      <ol className="grid grid-cols-7 gap-1 md:gap-1.5" aria-label="Stages">
        {STAGES.map(({ name, from }, index) => (
          <li
            key={name}
            aria-current={index === current ? "step" : undefined}
            className="min-w-0"
          >
            <span className="bg-track mb-2 block h-1.75 overflow-hidden rounded-full">
              <span
                className="bg-foreground block h-full rounded-full"
                style={{ width: `${filled(index) * 100}%` }}
              />
            </span>
            <b
              className={cn(
                "block truncate text-xs font-medium md:text-[0.90625rem]",
                index > current && "text-muted-foreground",
                index === current && "font-semibold",
              )}
            >
              {name}
            </b>
            <span className="text-muted-foreground hidden text-[0.78125rem] md:block">
              {index === current ? "You are here" : `Level ${from}`}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
