"use client";

import * as React from "react";

import { cn } from "@tutly/utils";

const TILES = {
  peach: "bg-tile-peach",
  mint: "bg-tile-mint",
  lav: "bg-tile-lav",
  pink: "bg-tile-pink",
  butter: "bg-tile-butter",
  sky: "bg-tile-sky",
  stone: "bg-tile-stone",
  lime: "bg-tile-lime",
  coral: "bg-tile-coral",
} as const;

export type Tile = keyof typeof TILES;

const TILE_NAMES = Object.keys(TILES) as Tile[];

/** Background colour from the account id. Never pass a name. */
export function tileFor(accountId: string | null | undefined): Tile {
  if (!accountId) return "stone";
  let hash = 0;
  for (const char of accountId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TILE_NAMES[hash % TILE_NAMES.length]!;
}

/** The person's photo, or the same neutral figure for everyone without one. */
export function PersonAvatar({
  accountId,
  src,
  size = 34,
  label = "",
  className,
  style,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  accountId?: string | null;
  src?: string | null;
  size?: number;
  /** Only when the name is not written next to it. */
  label?: string;
}) {
  const [failed, setFailed] = React.useState<string | null>(null);
  const tile = tileFor(accountId);
  const photo = src && failed !== src ? src : null;

  return (
    <span
      data-slot="person-avatar"
      className={cn(
        "inline-grid shrink-0 place-items-center overflow-hidden rounded-full",
        TILES[tile],
        className,
      )}
      style={{ width: size, height: size, ...style }}
      {...props}
    >
      <img
        key={photo ?? tile}
        src={photo ?? `/figures/neutral/${tile}.webp`}
        alt={label}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        referrerPolicy={photo ? "no-referrer" : undefined}
        onError={photo ? () => setFailed(photo) : undefined}
        className={
          photo
            ? "size-full object-cover"
            : "size-[92%] translate-y-[9%] object-contain"
        }
      />
    </span>
  );
}
