"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { fullDate } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { celebrate } from "@tutly/ui/celebrate";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  focusWindow,
} from "@tutly/ui/dialog";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";
import {
  BADGES,
  badgeSteps,
  earnedText,
  nextStep,
  openText,
} from "@tutly/utils/engagement";

import { BadgePicture } from "./BadgePicture";
import { LevelPanel } from "./LevelPanel";

type Wall = RouterOutputs["engagement"]["badges"];
type Earned = Wall["earned"][number];
type Open = Wall["open"][number];

/** What a student has earned, and what comes next. */
export function Badges({
  user,
}: {
  user: { id: string; image?: string | null };
}) {
  const { data, isError, refetch } = api.engagement.badges.useQuery();
  const [chosen, setChosen] = useState<Earned["id"] | null>(null);
  const isMobile = useIsMobile();
  useSeen(data);

  if (isError) return <LoadError onRetry={() => void refetch()} />;
  if (!data) return <BadgesSkeleton />;
  const { earned, open, level, surprisesLeft } = data;
  const total = earned.length + open.length + surprisesLeft;
  const count = `${earned.length} of ${total}`;
  const isEmpty = earned.length === 0;
  const picked = earned.find(({ id }) => id === chosen);
  // On a desktop the panel beside the wall is never empty.
  const shown = picked ?? (isMobile ? undefined : earned[0]);

  return (
    <div className="mx-auto max-w-[73.5rem]">
      <LevelPanel level={level} user={user} />
      <div className="mt-9 grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div>
          {isEmpty ? (
            <FirstBadge />
          ) : (
            <Section
              title="Yours"
              aside={<Count>{count}</Count>}
              className="mt-0"
            >
              <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 md:gap-2 xl:grid-cols-4">
                {earned.map((badge) => (
                  <WallItem
                    key={badge.id}
                    badge={badge}
                    isChosen={!isMobile && badge.id === shown?.id}
                    onChoose={() => setChosen(badge.id)}
                  />
                ))}
              </ul>
            </Section>
          )}
          <Section
            title={isEmpty ? "What you can earn" : "Next"}
            aside={isEmpty && <Count>{count}</Count>}
          >
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-x-9 gap-y-2.5 md:grid-cols-2">
              {open.map((badge) => (
                <NextItem key={badge.id} badge={badge} />
              ))}
              {surprisesLeft > 0 && <Surprises left={surprisesLeft} />}
            </ul>
          </Section>
        </div>
        <aside className="max-lg:mt-7">
          {isEmpty ? (
            <Panel title="How badges work">
              <div className="text-muted-foreground space-y-2">
                <p>Each one stands for real work, with a date.</p>
                <p>They stay for good.</p>
                <p>Nothing about learning is ever locked.</p>
              </div>
            </Panel>
          ) : (
            shown &&
            !isMobile && (
              <Panel className="lg:sticky lg:top-4">
                <Detail badge={shown} />
              </Panel>
            )
          )}
        </aside>
      </div>
      {isMobile && picked && (
        <Dialog open onOpenChange={(isOpen) => !isOpen && setChosen(null)}>
          <DialogContent onOpenAutoFocus={focusWindow}>
            <DialogHeader className="sr-only">
              <DialogTitle>{BADGES[picked.id].name}</DialogTitle>
              <DialogDescription>{lineOf(picked)}</DialogDescription>
            </DialogHeader>
            <Detail badge={picked} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

const lineOf = ({ id, count, course }: Earned) =>
  earnedText(id, { count, course });

/** The newest one moves once. After that all of them are known. */
function useSeen(data: Wall | undefined) {
  const isTold = useRef(false);
  const { mutate } = api.engagement.markBadgesSeen.useMutation({
    onError: () => undefined,
  });
  useEffect(() => {
    const news = data?.earned.filter((badge) => !badge.isSeen) ?? [];
    const [newest] = news;
    if (!newest || isTold.current) return;
    isTold.current = true;
    celebrate("badge", document.getElementById(`badge-${newest.id}`));
    mutate({ ids: news.map(({ id }) => id) });
  }, [data, mutate]);
}

const Count = ({ children }: { children: React.ReactNode }) => (
  <span className="text-muted-foreground text-small">{children}</span>
);

function WallItem({
  badge,
  isChosen,
  onChoose,
}: {
  badge: Earned;
  isChosen: boolean;
  onChoose: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={isChosen}
        onClick={onChoose}
        className={cn(
          "flex h-full w-full cursor-pointer flex-col items-center rounded-[1.125rem] px-1.5 pt-3 pb-3.5 text-center transition-colors duration-150 md:px-2 md:pt-4",
          isChosen ? "bg-panel" : "hover:bg-panel",
        )}
      >
        <span id={`badge-${badge.id}`} className="relative">
          <BadgePicture id={badge.id} count={badge.count} size={104} />
        </span>
        <b className="text-item mt-2.5 text-[0.9375rem]">
          {BADGES[badge.id].name}
        </b>
        <span className="text-muted-foreground mt-0.5 max-w-44 text-[0.84375rem] leading-[1.4] text-balance">
          {lineOf(badge)}
        </span>
      </button>
    </li>
  );
}

function Detail({ badge }: { badge: Earned }) {
  const { id, count, at } = badge;
  const steps = badgeSteps(id);
  const next = nextStep(id, count);
  return (
    <>
      <BadgePicture
        id={id}
        count={count}
        size={168}
        className="mx-auto mt-1 mb-3.5"
      />
      <p className="text-title text-[1.375rem]">{BADGES[id].name}</p>
      <p className="text-muted-foreground mt-1 mb-3">{lineOf(badge)}.</p>
      <Facts
        items={[
          { name: "Earned", value: fullDate(at).split(", ")[1] },
          ...(next ? [{ name: "Next step", value: next }] : []),
        ]}
      />
      {steps.length > 2 && (
        <ul className="border-line mt-3 grid grid-cols-3 border-t pt-3 text-center">
          {[
            { count: 0, label: "Not yet" },
            { count: steps[0]!, label: `From ${steps[0]}` },
            { count: steps[2]!, label: `From ${steps[2]}` },
          ].map((step) => (
            <li key={step.label} className="flex flex-col items-center gap-1">
              <BadgePicture id={id} count={step.count} size={60} />
              <span className="text-muted-foreground text-[0.78125rem]">
                {step.label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NextItem({ badge: { id, have, need, course } }: { badge: Open }) {
  return (
    <li className="flex items-center gap-4 py-2.5">
      <BadgePicture id={id} count={0} size={60} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-3">
          <b className="text-item truncate">{BADGES[id].name}</b>
          {need > 1 && (
            <span className="shrink-0 text-[0.84375rem] font-medium">
              {have} of {need}
            </span>
          )}
        </p>
        <p className="text-muted-foreground text-small text-pretty">
          {openText(id, { left: need - have, course })}
        </p>
        {have > 0 && (
          <span className="bg-track mt-2 block h-1.25 overflow-hidden rounded-full">
            <span
              className="bg-foreground block h-full rounded-full"
              style={{ width: `${(have / need) * 100}%` }}
            />
          </span>
        )}
      </div>
    </li>
  );
}

const Surprises = ({ left }: { left: number }) => (
  <li className="flex items-center gap-4 py-2.5">
    <img
      src="/figures/badges/lock-clay.webp"
      alt=""
      width={60}
      height={60}
      loading="lazy"
      className="size-15 shrink-0 object-contain"
    />
    <div className="min-w-0">
      <b className="text-item block">
        {left} {left === 1 ? "surprise" : "surprises"}
      </b>
      <p className="text-muted-foreground text-small">
        {left === 1
          ? "You see what it is once you earn it"
          : "You see what they are once you earn one"}
      </p>
    </div>
  </li>
);

const FirstBadge = () => (
  <section
    data-slot="panel"
    className="bg-panel rounded-panel flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:gap-7 sm:px-7"
  >
    <BadgePicture id="first" count={0} size={128} />
    <div>
      <h2 className="text-title">{BADGES.first.name}</h2>
      <p className="text-muted-foreground mt-0.5 mb-3.5">
        Hand in one assignment and your first badge is yours.
      </p>
      <Button asChild>
        <Link href="/assignments">See assignments</Link>
      </Button>
    </div>
  </section>
);

export function BadgesSkeleton() {
  return (
    <div className="mx-auto max-w-[73.5rem]" aria-busy>
      <Skeleton className="rounded-panel h-27" />
      <div className="mt-9 gap-x-10 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem]">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-52 rounded-[1.125rem]" />
          ))}
        </div>
        <Skeleton className="rounded-panel h-96 max-lg:mt-7" />
      </div>
    </div>
  );
}
