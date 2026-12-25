import * as React from "react";

import { cn } from "@tutly/utils";

export interface FrontRowPerson {
  id: string;
  name: string;
  points: number;
  place: number;
  me?: boolean;
}

const HEIGHT = {
  md: { 1: "h-[118px]", 2: "h-[88px]", 3: "h-[68px]" },
  lg: {
    1: "h-[150px] @xl:h-[216px]",
    2: "h-[116px] @xl:h-[164px]",
    3: "h-[92px] @xl:h-[124px]",
  },
} as const;

/** The top three on steps. Height and number show the place, never a metal. */
export function FrontRow({
  people,
  portrait,
  size = "md",
  className,
}: {
  people: FrontRowPerson[];
  portrait: (person: FrontRowPerson) => React.ReactNode;
  size?: "md" | "lg";
  className?: string;
}) {
  const [first, second, third] = people;
  const order = [second, first, third].filter(
    (person): person is FrontRowPerson => person !== undefined,
  );
  const large = size === "lg";

  return (
    <ol
      className={cn(
        "@container mx-auto grid w-full auto-cols-fr grid-flow-col items-end",
        large ? "gap-2 @xl:gap-3.5" : "gap-2",
        order.length < 3 && "max-w-[70%]",
        className,
      )}
    >
      {order.map((person) => (
        <li
          key={person.id}
          className="min-w-0"
          style={{ order: order.indexOf(person) }}
        >
          <div
            className={cn(
              "overflow-hidden",
              large ? "h-32 rounded-2xl @xl:h-[188px]" : "h-[100px] rounded-xl",
            )}
          >
            {portrait(person)}
          </div>
          <div
            className={cn(
              "mt-1.5 flex flex-col justify-between",
              large
                ? "rounded-2xl p-3 @xl:p-4.5"
                : "rounded-xl px-3 pt-2 pb-2.5",
              HEIGHT[size][Math.min(3, person.place) as 1 | 2 | 3],
              person.me
                ? "bg-lamp text-lamp-foreground"
                : person.place === 1
                  ? "bg-primary text-primary-foreground"
                  : "bg-step text-foreground",
            )}
          >
            <span
              className={cn(
                "leading-none font-bold tracking-[-0.06em]",
                large ? "text-5xl @xl:text-7xl" : "text-[34px]",
                person.place > 2 &&
                  (large ? "text-4xl @xl:text-6xl" : "text-[27px]"),
              )}
            >
              <span className="sr-only">Place </span>
              {person.place}
            </span>
            <span
              className={cn(
                "flex items-baseline justify-between gap-1.5 leading-tight font-semibold",
                large ? "text-sm @xl:text-lg" : "text-[13px]",
              )}
            >
              <span className="truncate">
                {person.me ? "You" : person.name.trim().split(/\s+/)[0]}
              </span>
              <span>{person.points}</span>
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}
