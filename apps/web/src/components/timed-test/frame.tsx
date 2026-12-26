"use client";

import type { ReactNode } from "react";
import { Bookmark, Check, CloudOff, List, X } from "lucide-react";

import { timeOfDay } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

const MINUTE = 60_000;
/** From here on the time stands out. It never blinks and is never red. */
export const LAST_MINUTES = 5;

/** "1:04:09" or "24:18". */
export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const [hours, minutes] = [
    Math.floor(seconds / 3600),
    Math.floor((seconds % 3600) / 60),
  ];
  const two = (value: number) => String(value).padStart(2, "0");
  const rest = two(seconds % 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${rest}` : `${minutes}:${rest}`;
}

const AROUND = 2 * Math.PI * 15;

/** How much of the time has passed, from 0 to 1. */
export function Ring({
  share,
  isLast = false,
}: {
  share: number;
  isLast?: boolean;
}) {
  const circle = {
    cx: 18,
    cy: 18,
    r: 15,
    fill: "none",
    strokeWidth: 5,
  };
  return (
    <svg viewBox="0 0 36 36" className="size-6.5 -rotate-90" aria-hidden>
      <circle
        {...circle}
        className={isLast ? "stroke-background/30" : "stroke-track"}
      />
      <circle
        {...circle}
        className={isLast ? "stroke-background" : "stroke-foreground"}
        strokeLinecap="round"
        strokeDasharray={AROUND}
        strokeDashoffset={AROUND * (1 - Math.min(1, Math.max(0, share)))}
      />
    </svg>
  );
}

function Clock({ left, whole }: { left: number; whole: number }) {
  const isLast = left <= LAST_MINUTES * MINUTE;
  return (
    <span
      role="timer"
      aria-label="Time left"
      className={cn(
        "flex items-center gap-2 max-md:mr-auto",
        isLast &&
          "bg-foreground text-background h-10 rounded-full pr-4 pl-2 md:-mr-1",
      )}
    >
      <Ring share={1 - left / whole} isLast={isLast} />
      <b
        className={cn(
          "font-semibold tracking-[-0.02em] tabular-nums",
          isLast && "text-lg font-[650]",
        )}
      >
        {clockText(left)}
      </b>
      <small
        className={cn(
          "text-[0.90625rem] max-md:sr-only",
          isLast ? "opacity-75" : "text-muted-foreground",
        )}
      >
        left
      </small>
    </span>
  );
}

/** The one line above everything: name, time, saved, hand in. */
export function TopLine({
  title,
  left,
  whole,
  saving,
  onList,
  onHandIn,
}: {
  title: string;
  /** In milliseconds. */
  left: number;
  whole: number;
  saving: "saved" | "saving" | "offline";
  onList?: () => void;
  onHandIn?: () => void;
}) {
  const isOffline = saving === "offline";
  return (
    <header className="border-line bg-background sticky top-0 z-10 flex h-15 shrink-0 items-center gap-3.5 border-b pr-2.5 pl-4 md:h-17 md:gap-5.5 md:pr-6 md:pl-7">
      <b className="mr-auto min-w-0 truncate text-[1.0625rem] font-semibold tracking-[-0.015em] max-md:hidden">
        {title}
      </b>
      <Clock left={left} whole={whole} />
      <span
        role="status"
        className={cn(
          "flex items-center gap-1.5 text-[0.90625rem]",
          isOffline ? "font-[550]" : "text-muted-foreground",
        )}
      >
        {isOffline ? (
          <CloudOff className="size-4" aria-hidden />
        ) : (
          <Check
            className={cn("size-4", saving === "saving" && "opacity-30")}
            aria-hidden
          />
        )}
        <span className={isOffline ? "max-md:sr-only" : "max-[22rem]:sr-only"}>
          {isOffline
            ? "On this device"
            : saving === "saving"
              ? "Saving"
              : "Saved"}
        </span>
      </span>
      {onList && (
        <button
          type="button"
          aria-label="All questions"
          onClick={onList}
          className="grid size-10 cursor-pointer place-items-center md:hidden"
        >
          <List className="size-5.5" />
        </button>
      )}
      {onHandIn && (
        <Button variant="secondary" onClick={onHandIn}>
          Hand in
        </Button>
      )}
    </header>
  );
}

/** One line above the question. It never covers it and never takes the focus. */
export function Strip({
  icon,
  children,
  action,
  onClose,
  className,
}: {
  icon: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  onClose?: () => void;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "bg-panel rounded-box mx-auto mt-3 -mb-1.5 flex min-h-13 w-[calc(100%-1.5rem)] max-w-283 flex-wrap items-center gap-3 py-2 pr-3 pl-3.5 text-[0.96875rem] leading-[1.4] md:mt-4.5 md:-mb-2 md:w-[calc(100%-3.5rem)] md:flex-nowrap md:pl-4.5 [&>svg]:size-4.5 [&>svg]:shrink-0",
        className,
      )}
    >
      {icon}
      <p className="min-w-0 flex-1 [&_b]:font-semibold">{children}</p>
      {action}
      {onClose && (
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="text-muted-foreground hover:text-foreground grid size-9 cursor-pointer place-items-center"
        >
          <X className="size-4.25" />
        </button>
      )}
    </div>
  );
}

/** Where every question stands. */
export interface Spot {
  number: number;
  part: number;
  isAnswered: boolean;
  isLater: boolean;
}

function SpotButton({
  spot,
  isHere,
  onOpen,
}: {
  spot: Spot;
  isHere: boolean;
  onOpen: (number: number) => void;
}) {
  const { number, isAnswered, isLater } = spot;
  const words = [
    `Question ${number}`,
    isAnswered ? "answered" : "empty",
    ...(isLater ? ["for later"] : []),
  ].join(", ");
  return (
    <button
      type="button"
      data-spot={number}
      aria-label={words}
      aria-current={isHere ? "step" : undefined}
      onClick={() => onOpen(number)}
      className={cn(
        "text-small relative grid size-10 cursor-pointer place-items-center rounded-full font-[550] md:size-9",
        isHere
          ? "bg-foreground text-background"
          : isAnswered
            ? "bg-foreground/13 text-foreground"
            : "text-muted-foreground ring-muted-foreground/32 ring-[1.5px] ring-inset",
      )}
    >
      {number}
      {isLater && (
        <Bookmark
          aria-hidden
          className="stroke-panel fill-foreground absolute -top-0.75 -right-0.75 size-4 stroke-2"
        />
      )}
    </button>
  );
}

/** Every question by part, and what the circles mean. */
export function Spots({
  spots,
  parts,
  here,
  onOpen,
}: {
  spots: Spot[];
  parts: (string | null)[];
  here: number;
  onOpen: (number: number) => void;
}) {
  const count = (fits: (spot: Spot) => boolean) => spots.filter(fits).length;
  const dot = "grid size-4 place-items-center rounded-full";
  const meanings = [
    {
      name: "Answered",
      value: count(({ isAnswered }) => isAnswered),
      sign: <i className={cn(dot, "bg-foreground/13")} />,
    },
    {
      name: "For later",
      value: count(({ isLater }) => isLater),
      sign: (
        <span className={dot}>
          <Bookmark className="fill-foreground size-3" />
        </span>
      ),
    },
    {
      name: "Empty",
      value: count(({ isAnswered }) => !isAnswered),
      sign: (
        <i
          className={cn(
            dot,
            "ring-muted-foreground/32 ring-[1.5px] ring-inset",
          )}
        />
      ),
    },
  ];
  return (
    <>
      {parts.map((title, part) => {
        const own = spots.filter((spot) => spot.part === part);
        if (own.length === 0) return null;
        return (
          <section key={part} aria-label={title ?? `Part ${part + 1}`}>
            {parts.length > 1 && (
              <h3 className="text-muted-foreground text-small mt-3.5 mb-2 font-medium">
                {title ?? `Part ${part + 1}`}
              </h3>
            )}
            <div className="grid grid-cols-7 justify-items-center gap-y-2.25 max-md:max-w-85 md:-mx-1 md:grid-cols-6 md:gap-y-1.75">
              {own.map((spot) => (
                <SpotButton
                  key={spot.number}
                  spot={spot}
                  isHere={spot.number === here}
                  onOpen={onOpen}
                />
              ))}
            </div>
          </section>
        );
      })}
      <dl className="border-track mt-4.5 border-t pt-3.5">
        {meanings.map(({ name, value, sign }) => (
          <div
            key={name}
            className="flex items-center gap-2.5 py-1 text-[0.90625rem]"
          >
            {sign}
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="ml-auto font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/** When one cannot write anyway: one sentence and at most one button. */
export function WholePage({
  icon,
  title,
  children,
  action,
  waiting,
  top,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  /** Something is still going on, and since when. */
  waiting?: ReactNode;
  top?: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col">
      {top}
      <section
        role="alert"
        className="mx-auto grid max-w-117.5 flex-1 content-center justify-items-center px-6 pt-6 pb-24 text-center"
      >
        <span className="bg-soft mb-5 grid size-16 place-items-center rounded-full [&_svg]:size-6.5">
          {icon}
        </span>
        <h1 className="text-title">{title}</h1>
        <p className="text-muted-foreground mt-1.75 text-base leading-normal">
          {children}
        </p>
        {action && (
          <div className="mt-6 [&_button]:h-11.5 [&_button]:px-6">{action}</div>
        )}
        {waiting && (
          <p className="text-muted-foreground mt-6.5 text-[0.90625rem]">
            <span className="bg-track mx-auto mb-3 block h-1 w-45 overflow-hidden rounded-full">
              <i className="bg-foreground animate-working block h-full w-1/4 rounded-full" />
            </span>
            {waiting}
          </p>
        )}
      </section>
    </div>
  );
}

export const atTime = (date: Date | number) => timeOfDay(new Date(date));
