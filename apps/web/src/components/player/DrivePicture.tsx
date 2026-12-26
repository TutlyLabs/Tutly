"use client";

import { useEffect, useState } from "react";

import { driveEmbed } from "@tutly/utils/video-link";

import { usePlayer } from "./context";

/**
 * Drive's own player. It says nothing about the place and can only be loaded at
 * a second. Google does not document that: if it stops, the video starts at 0.
 */
export function DrivePicture({
  id,
  resourceKey,
  title,
  canJump,
  startAtSec = 0,
}: {
  id: string;
  resourceKey: string | null;
  title: string;
  canJump: boolean;
  startAtSec?: number;
}) {
  const player = usePlayer();
  const [start, setStart] = useState({ second: startAtSec, turn: 0 });

  useEffect(() => {
    const detach = player.attach(
      canJump
        ? {
            load: (second) =>
              setStart(({ turn }) => ({ second, turn: turn + 1 })),
          }
        : {},
    );
    player.set({ isReady: true });
    return detach;
  }, [canJump, player]);

  return (
    <iframe
      // The same time twice has to load again.
      key={start.turn}
      src={driveEmbed({ id, resourceKey }, start.second)}
      title={title}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      allowFullScreen
      className="absolute inset-0 size-full border-0"
    />
  );
}
