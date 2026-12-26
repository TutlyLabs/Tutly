import { Fragment } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";

import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

export interface Ranked {
  key: string;
  place: number;
  name: string;
  image: string | null;
  points: number;
  isMe: boolean;
  movement?: number | null;
}

/** Between two people, but not at the own row, which has its own ground. */
const LINE_ABOVE =
  "before:bg-line before:absolute before:inset-x-2.5 before:top-0 before:h-px first:before:hidden [[data-me]+&]:before:hidden [[data-cut]+&]:before:hidden md:before:inset-x-4";

/** One person per line, with a line where moving up ends. */
export function RankTable<T extends Ranked>({
  people,
  cut,
  detail,
  action,
  unit = "points",
}: {
  people: readonly T[];
  /** After how many places, and what it says. */
  cut?: { after: number; text: string } | null;
  /** The second line, for example who is behind a nickname. */
  detail?: (person: T) => React.ReactNode;
  action?: (person: T) => React.ReactNode;
  unit?: string;
}) {
  const last = cut
    ? people.filter((person) => person.place <= cut.after).slice(-1)[0]
    : undefined;
  return (
    <ol className="text-item font-normal">
      {people.map((person) => (
        <Fragment key={person.key}>
          <li
            data-me={person.isMe || undefined}
            className={cn(
              "relative",
              person.isMe ? "sticky bottom-3 z-1" : LINE_ABOVE,
            )}
          >
            <div
              className={cn(
                "flex h-15 items-center gap-3 px-2.5 md:px-4",
                person.isMe && "rounded-[0.875rem] bg-(--you)",
              )}
            >
              <span className="text-muted-foreground w-6 shrink-0 text-center font-semibold">
                {person.place}
              </span>
              {person.movement !== undefined && (
                <Movement places={person.movement} />
              )}
              <PersonAvatar
                accountId={person.key}
                src={person.image}
                size={38}
              />
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "truncate",
                    person.isMe ? "font-semibold" : "font-medium",
                  )}
                >
                  {person.isMe ? "You" : person.name}
                </p>
                {detail?.(person)}
              </div>
              <span className="font-semibold tabular-nums">
                {person.points}
                <span className="sr-only"> {unit}</span>
              </span>
              {action?.(person)}
            </div>
          </li>
          {cut && person === last && (
            <li
              data-cut
              className="text-muted-foreground text-small before:bg-line after:bg-line flex items-center gap-2.5 px-4 py-2.5 font-semibold before:h-px before:flex-1 after:h-px after:flex-1"
            >
              {cut.text}
            </li>
          )}
        </Fragment>
      ))}
    </ol>
  );
}

function Movement({ places }: { places: number | null }) {
  const Icon = (places ?? 0) > 0 ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "hidden w-8 shrink-0 items-center justify-center gap-px text-[0.78125rem] font-semibold md:flex",
        (places ?? 0) > 0 ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {places ? (
        <>
          <Icon className="size-3.25" aria-hidden />
          <span className="sr-only">{places > 0 ? "up" : "down"}</span>
          {Math.abs(places)}
        </>
      ) : (
        <span aria-hidden>–</span>
      )}
    </span>
  );
}
