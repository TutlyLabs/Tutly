"use client";

import { useState } from "react";
import { cn } from "@tutly/utils";

const TINTS = [
  "bg-[color-mix(in_oklab,var(--chart-1)_18%,var(--card))]",
  "bg-[color-mix(in_oklab,var(--chart-2)_26%,var(--card))]",
  "bg-[color-mix(in_oklab,var(--chart-3)_20%,var(--card))]",
  "bg-[color-mix(in_oklab,var(--chart-4)_20%,var(--card))]",
  "bg-[color-mix(in_oklab,var(--chart-5)_24%,var(--card))]",
];

function tintFor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TINTS[hash % TINTS.length]!;
}

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return `${words[0]?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase();
}

export function UserAvatar({
  src,
  name,
  size = 32,
  className,
}: {
  src?: string | null;
  name: string;
  size?: number;
  className?: string;
}) {
  const [error, setError] = useState(false);

  if (src && !error) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={cn("shrink-0 rounded-full object-cover", className)}
        style={{ width: size, height: size }}
        onError={() => setError(true)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        "text-foreground flex shrink-0 items-center justify-center rounded-full font-semibold",
        tintFor(name),
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initialsOf(name)}
    </span>
  );
}
