"use client";

import { useState } from "react";
import { cn } from "@tutly/utils";

const COLORS = [
  "bg-[color-mix(in_oklab,var(--primary)_14%,var(--card))] text-primary",
  "bg-[color-mix(in_oklab,var(--success)_14%,var(--card))] text-success",
  "bg-[color-mix(in_oklab,var(--chart-4)_14%,var(--card))] text-chart-4",
  "bg-[color-mix(in_oklab,var(--warning)_14%,var(--card))] text-warning",
  "bg-[color-mix(in_oklab,var(--info)_14%,var(--card))] text-info",
  "bg-[color-mix(in_oklab,var(--destructive)_12%,var(--card))] text-destructive",
];

function colorFor(name: string) {
  return COLORS[name.charCodeAt(0) % COLORS.length]!;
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
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();

  if (src && !error) {
    return (
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={cn("bg-muted shrink-0 rounded-full object-cover", className)}
        style={{ width: size, height: size, minWidth: size, minHeight: size }}
        onError={() => setError(true)}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        colorFor(name),
        className,
      )}
      style={{
        width: size,
        height: size,
        minWidth: size,
        minHeight: size,
        fontSize: size * 0.38,
      }}
    >
      {initials}
    </div>
  );
}
