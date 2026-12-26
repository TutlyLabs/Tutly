"use client";

import { Coffee, Plus } from "lucide-react";

import { firstName } from "@/lib/rooms/words";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { cn } from "@tutly/utils";

export interface SeatAtTable {
  /** `null`: a free seat, which invites. */
  id: string | null;
  name?: string;
  image?: string | null;
  isYou?: boolean;
  /** Instead of the first name. */
  label?: string;
  what?: string | null;
  /** `PALE` until they come. */
  state: "IN" | "BREAK" | "PALE";
}

const SIZES = {
  usual:
    "[--rx:128px] [--ry:156px] [--top:196px] min-h-[31.5rem] md:[--rx:224px] md:[--ry:180px] md:[--top:272px] md:min-h-[32.5rem]",
  three:
    "[--cy:calc(50%-22px)] md:[--cy:calc(50%-32px)] max-md:min-h-[28.5rem]",
  many: "[--rx:134px] [--ry:176px] [--top:184px] min-h-[31.25rem] md:[--rx:278px] md:[--ry:194px] md:[--top:256px] md:min-h-[36.25rem]",
  small:
    "[--rx:118px] [--ry:118px] [--top:152px] min-h-[23.75rem] w-full max-w-[26.25rem]",
  smallMany: "[--rx:136px] [--ry:136px]",
};

/**
 * The timer lies in the middle, one sits in front and the friends around it.
 * Nothing moves on it but the ring.
 */
export function Table({
  seats,
  isSmall,
  onFree,
  children,
  menuOf,
}: {
  /** The own one first. */
  seats: readonly SeatAtTable[];
  isSmall?: boolean;
  onFree?: () => void;
  /** What lies in the middle. */
  children: React.ReactNode;
  /** Wraps the face of a friend. */
  menuOf?: (id: string, face: React.ReactNode) => React.ReactNode;
}) {
  const isMany = seats.length > 4;
  const around = 360 / Math.max(2, seats.length);
  return (
    <div
      className={cn(
        "relative w-full flex-1 [--cy:50%]",
        isSmall ? SIZES.small : isMany ? SIZES.many : SIZES.usual,
        isSmall && isMany && SIZES.smallMany,
        !isSmall && seats.length === 3 && SIZES.three,
      )}
    >
      <div
        className={cn(
          "absolute top-(--cy) left-1/2 grid size-(--top) -translate-1/2 place-items-center rounded-full text-center",
          isSmall ? "bg-soft" : "bg-soft md:bg-background md:dark:bg-raised",
        )}
      >
        {children}
      </div>
      <ol>
        {seats.map((seat, index) => {
          const angle = ((90 + index * around) * Math.PI) / 180;
          const [x, y] = [Math.cos(angle), Math.sin(angle)];
          return (
            <Place
              key={seat.id ?? "free"}
              seat={seat}
              isUp={y < -0.3}
              isMany={isMany}
              isWide={seats.length <= 3}
              isSmall={isSmall}
              onFree={onFree}
              menuOf={menuOf}
              style={{
                left: `calc(50% + ${x.toFixed(3)} * var(--rx))`,
                top: `calc(var(--cy) + ${y.toFixed(3)} * var(--ry))`,
              }}
            />
          );
        })}
      </ol>
    </div>
  );
}

function Place({
  seat: { id, name = "", image, isYou, label: own, what, state },
  isUp,
  isMany,
  isWide,
  isSmall,
  onFree,
  menuOf,
  style,
}: {
  seat: SeatAtTable;
  /** The name stands on the outside. */
  isUp: boolean;
  isMany: boolean;
  isWide: boolean;
  isSmall?: boolean;
  onFree?: () => void;
  menuOf?: (id: string, face: React.ReactNode) => React.ReactNode;
  style: React.CSSProperties;
}) {
  const label =
    own ?? (id === null ? "Invite" : isYou ? "You" : firstName(name));
  const face = id !== null && (
    <PersonAvatar
      accountId={id}
      src={image}
      size={60}
      className={cn(
        "block transition-opacity duration-300",
        isMany && (isSmall ? "size-11!" : "max-md:size-13!"),
        state === "IN" &&
          "shadow-[0_0_0_3px_var(--around),0_0_0_5.5px_var(--foreground)]",
        state === "BREAK" && "shadow-[0_0_0_4px_var(--around)]",
        state === "PALE" && "opacity-40",
      )}
    />
  );
  return (
    <li
      className={cn(
        "absolute size-0",
        isSmall
          ? "[--around:var(--background)]"
          : "[--around:var(--background)] md:[--around:var(--panel)]",
      )}
      style={style}
    >
      <span className="absolute -translate-1/2 rounded-full">
        {id === null ? (
          <button
            type="button"
            aria-label="Invite somebody"
            onClick={onFree}
            className="text-muted-foreground hover:text-foreground grid size-15 cursor-pointer place-items-center rounded-full border-[1.75px] border-dashed border-[color-mix(in_srgb,var(--muted-foreground)_55%,var(--around))] transition-colors duration-150 [&_svg]:size-5.5"
          >
            <Plus aria-hidden />
          </button>
        ) : isYou || !menuOf ? (
          face
        ) : (
          menuOf(id, face)
        )}
        {state === "BREAK" && (
          <span className="bg-raised pointer-events-none absolute -right-1.25 -bottom-0.75 grid size-6.5 place-items-center rounded-full shadow-[0_0_0_3px_var(--around)]">
            <Coffee className="size-3.5" aria-hidden />
            <span className="sr-only">On a break</span>
          </span>
        )}
      </span>
      <p
        className={cn(
          "absolute left-0 -translate-x-1/2 text-center leading-[1.3]",
          isWide ? "w-36.5" : "w-28",
          "md:w-39",
          isMany && isSmall
            ? isUp
              ? "bottom-7.5"
              : "top-7.5"
            : isMany
              ? isUp
                ? "bottom-8.75 md:bottom-10.25"
                : "top-8.75 md:top-10.25"
              : isUp
                ? "bottom-10.25"
                : "top-10.25",
        )}
      >
        <b className="block truncate text-[0.9375rem] font-semibold">{label}</b>
        {what && (
          <span
            className={cn(
              "text-muted-foreground line-clamp-2 text-[0.8125rem] text-balance md:text-[0.84375rem]",
              isMany && (isSmall ? "hidden" : "max-md:hidden"),
            )}
          >
            {what}
          </span>
        )}
      </p>
    </li>
  );
}
