"use client";

import { useState } from "react";

import { LetterPortrait } from "@tutly/ui/letter-portrait";
import { cn } from "@tutly/utils";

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
        className={cn("shrink-0 object-cover", className)}
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
        }}
        onError={() => setError(true)}
      />
    );
  }

  return <LetterPortrait name={name} size={size} className={className} />;
}
