import type { BadgeId } from "@tutly/utils/engagement";
import { BADGES, isPremium } from "@tutly/utils/engagement";
import { cn } from "@tutly/utils";

function sourceOf(id: BadgeId, count: number) {
  if (id === "gold")
    return count > 0
      ? "/figures/league/gold.webp"
      : "/figures/badges/trophy-clay.webp";
  const finish =
    count === 0 ? "clay" : isPremium(id, count) ? "premium" : "color";
  return `/figures/badges/${BADGES[id].object}-${finish}.webp`;
}

/** Grey while it is not earned, black and gold from the third step. */
export function BadgePicture({
  id,
  count,
  size,
  className,
}: {
  id: BadgeId;
  /** 0 while it is not earned. */
  count: number;
  size: number;
  className?: string;
}) {
  return (
    <img
      src={sourceOf(id, count)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={cn("shrink-0 object-contain", className)}
      style={{ width: size, height: size }}
    />
  );
}
