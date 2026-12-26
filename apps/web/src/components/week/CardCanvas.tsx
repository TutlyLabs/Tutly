"use client";

import { useEffect, useRef, useState } from "react";

import type { Card } from "@/lib/week/draw";
import { drawCard, HEIGHTS, WIDTH } from "@/lib/week/draw";
import { cn } from "@tutly/utils";

const CREST = "/figures/crest.png";

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    // Without a size it cannot be drawn.
    image.onload = () => resolve(image.naturalWidth > 0 ? image : null);
    image.onerror = () => resolve(null);
    image.src = src;
  });

/** What the page knows. Pictures and the font are found here. */
export type CardContent = Omit<Card, "photo" | "crest" | "font"> & {
  photo: string | null;
};

/** Draws the card in its real size. */
export async function paint(canvas: HTMLCanvasElement, content: CardContent) {
  const font = getComputedStyle(document.body).fontFamily;
  const [photo, crest] = await Promise.all([
    content.photo ? load(content.photo) : null,
    load(CREST),
    ...[500, 600, 700].map((weight) =>
      document.fonts.load(`${weight} 40px ${font}`, content.words),
    ),
  ]);
  const pen = canvas.getContext("2d");
  if (!pen) return;
  canvas.width = WIDTH;
  canvas.height = HEIGHTS[content.form];
  drawCard(pen, { ...content, photo, crest, font });
}

/** The picture itself, only smaller: what one sees is what is shared. */
export function CardCanvas({
  content,
  className,
}: {
  content: CardContent;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isDrawn, setDrawn] = useState(false);
  const text = JSON.stringify(content);
  useEffect(() => {
    let isLatest = true;
    // Beside the page, so that a slower picture does not end on top.
    const next = document.createElement("canvas");
    void paint(next, JSON.parse(text) as CardContent).then(() => {
      const shown = canvas.current;
      if (!isLatest || !shown) return;
      shown.width = next.width;
      shown.height = next.height;
      shown.getContext("2d")?.drawImage(next, 0, 0);
      setDrawn(true);
    });
    return () => {
      isLatest = false;
    };
  }, [text]);
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={`${content.heading}, ${content.dates}. ${content.words} ${content.small}`}
      width={WIDTH}
      height={HEIGHTS[content.form]}
      className={cn(
        "bg-track block transition-opacity duration-200",
        !isDrawn && "opacity-60",
        className,
      )}
    />
  );
}
