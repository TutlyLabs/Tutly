"use client";

import { useState } from "react";

import { tileFor } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

import type { Ranked } from "./RankTable";

const TILES = {
  mint: "bg-tile-mint",
  lav: "bg-tile-lav",
  pink: "bg-tile-pink",
  sky: "bg-tile-sky",
  stone: "bg-tile-stone",
  lime: "bg-tile-lime",
} as const;
const HEIGHTS = ["h-47 md:h-59", "h-42 md:h-51.5", "h-38 md:h-46"];

/** The first three, second on the left. Only for a list of at least three. */
export function Winners({
  people,
  unit = "points",
}: {
  people: readonly Ranked[];
  unit?: string;
}) {
  const [first, second, third] = people;
  if (!first || !second || !third) return null;
  return (
    <ol className="grid grid-cols-3 items-end gap-2 md:gap-3">
      {[second, first, third].map((person) => (
        <Winner
          key={person.key}
          person={person}
          unit={unit}
          height={HEIGHTS[people.indexOf(person)]!}
        />
      ))}
    </ol>
  );
}

function Winner({
  person,
  height,
  unit,
}: {
  person: Ranked;
  height: string;
  unit: string;
}) {
  const [hasFailed, setFailed] = useState(false);
  const tile = tileFor(person.key);
  const photo = hasFailed ? null : person.image;
  const [first, ...rest] = (person.isMe ? "You" : person.name).split(" ");
  return (
    <li
      className={cn(
        "rounded-box md:rounded-panel relative flex flex-col overflow-hidden p-3 text-[#17181c] md:p-4",
        TILES[tile],
        height,
      )}
    >
      <img
        src={photo ?? `/figures/neutral-large/${tile}.webp`}
        alt=""
        referrerPolicy={photo ? "no-referrer" : undefined}
        onError={() => setFailed(true)}
        className={
          photo
            ? "absolute top-3 right-3 size-14 rounded-xl object-cover md:inset-y-2.5 md:right-2.5 md:h-[calc(100%-1.25rem)] md:w-[47%]"
            : "absolute right-1/2 bottom-13 h-[62%] w-auto max-w-none translate-x-1/2 md:right-[-1.1rem] md:bottom-[-1rem] md:h-[86%] md:translate-x-0"
        }
      />
      <img
        src={`/figures/medals/${Math.min(person.place, 3)}.webp`}
        alt=""
        width={44}
        height={44}
        className="relative -ml-1 size-8.5 md:mb-1.5 md:size-11"
      />
      <p className="relative mt-auto text-sm leading-tight font-semibold tracking-[-0.02em] md:mt-0 md:max-w-[52%] md:text-[1.0625rem]">
        <span className="sr-only">{person.place}. place: </span>
        <span className="block truncate">{first}</span>
        <span className="hidden truncate md:block">{rest.join(" ")}</span>
      </p>
      <p className="relative leading-none md:mt-auto">
        <span className="text-lg font-semibold tracking-[-0.035em] md:text-[1.625rem]">
          {person.points}
        </span>
        <span className="text-xs opacity-75 md:text-[0.84375rem]"> {unit}</span>
      </p>
    </li>
  );
}
