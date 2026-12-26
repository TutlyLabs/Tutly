"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronUp,
  Clock,
  EllipsisVertical,
  MessageCircle,
  WifiOff,
} from "lucide-react";

import { useHeading } from "@/components/shell/heading";
import { SearchBox } from "@/components/teach/SearchBox";
import { useNow } from "@/hooks/use-now";
import { plural } from "@/lib/plural";
import { timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";
import { readRecord } from "@tutly/utils/papers";

import type { Act } from "./RoomDialogs";
import type { Filter, Room, RoomRow } from "./room";
import { atTime, Ring, Strip } from "../frame";
import { ALL_TESTS, resultsHref } from "../setup/links";
import { moment } from "../words";
import { count, Numbers } from "./Numbers";
import {
  findRows,
  firstName,
  minutesLeft,
  noticedWords,
  standWords,
} from "./room";
import { RoomDialog } from "./RoomDialogs";
import { useRoom } from "./use-room";

const PAGE = "mx-auto max-w-[73.5rem]";
const FIRST = 12;
const COLUMNS =
  "md:grid md:grid-cols-[minmax(0,1.15fr)_6rem_minmax(0,1.25fr)_5.5rem_1.625rem] md:items-center md:gap-4.5";

function Person({ row }: { row: RoomRow }) {
  return (
    <span className="flex min-w-0 items-center gap-3 text-left leading-[1.3]">
      <PersonAvatar accountId={row.id} src={row.image} size={36} />
      <span className="min-w-0">
        <span className="block truncate text-[0.9375rem] font-semibold tracking-[-0.01em]">
          {row.name}
        </span>
        <span className="text-muted-foreground block truncate text-[0.84375rem]">
          {row.rollNumber}
        </span>
      </span>
    </span>
  );
}

function More({
  row,
  isReleased,
  onAct,
}: {
  row: RoomRow;
  isReleased: boolean;
  onAct: (act: Act) => void;
}) {
  const isIn = row.stand === "handedIn";
  if (isIn && isReleased) return <span />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`More for ${row.name}`}
        className="text-muted-foreground hover:text-foreground grid h-9 w-7.5 cursor-pointer place-items-center rounded-full"
      >
        <EllipsisVertical className="size-4.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {isIn ? (
          <DropdownMenuItem onSelect={() => onAct({ what: "back", row })}>
            Let back in
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => onAct({ what: "time", row })}>
            More time
          </DropdownMenuItem>
        )}
        {row.stand === "writing" && (
          <DropdownMenuItem onSelect={() => onAct({ what: "end", row })}>
            End for {firstName(row.name)}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Everything that happened, in the words the student reads as well. */
function OpenRow({
  testId,
  row,
  time,
  onClose,
  onAct,
  isReleased,
}: {
  testId: string;
  row: RoomRow;
  time: string;
  onClose: () => void;
  onAct: (act: Act) => void;
  isReleased: boolean;
}) {
  const { data, isError, refetch } = api.papers.studentRecord.useQuery(
    { testId, username: row.username },
    { refetchInterval: row.stand === "writing" ? 10_000 : false },
  );
  const name = firstName(row.name);
  return (
    <li className="bg-panel rounded-box -mx-4 border-0! px-4 pt-3 pb-4">
      <button
        type="button"
        aria-expanded
        onClick={onClose}
        className="flex w-full cursor-pointer items-center gap-4.5"
      >
        <span className="min-w-0 flex-1">
          <Person row={row} />
        </span>
        <b className="text-[0.90625rem] font-semibold">{time}</b>
        <ChevronUp aria-hidden className="text-muted-foreground size-4.75" />
      </button>
      <div className="md:pl-12">
        {isError ? (
          <LoadError onRetry={() => void refetch()} className="bg-track mt-3" />
        ) : data === undefined ? (
          <Skeleton className="mt-3 h-28" />
        ) : data === null ? (
          <p className="text-muted-foreground mt-3 text-[0.90625rem]">
            {name} has not started yet.
          </p>
        ) : (
          <>
            <ol className="mt-3">
              {readRecord(data.record).map(({ at, text }, index) => (
                <li key={index} className="flex py-1 text-[0.90625rem]">
                  <time
                    dateTime={at.toISOString()}
                    className="text-muted-foreground w-23 shrink-0"
                  >
                    {timeOfDay(at)}
                  </time>
                  {text}
                </li>
              ))}
            </ol>
            <p className="text-muted-foreground text-small mt-2.5">
              {name} sees the same list after the test.
            </p>
          </>
        )}
        <div className="mt-3.5 flex flex-wrap gap-2 max-md:*:flex-1">
          {row.stand === "handedIn" ? (
            !isReleased && (
              <Button
                variant="secondary"
                className="bg-track"
                onClick={() => onAct({ what: "back", row })}
              >
                Let back in
              </Button>
            )
          ) : (
            <Button
              variant="secondary"
              className="bg-track"
              onClick={() => onAct({ what: "time", row })}
            >
              <Clock />
              More time
            </Button>
          )}
          {row.stand === "writing" && (
            <Button
              variant="secondary"
              className="bg-track"
              onClick={() => onAct({ what: "end", row })}
            >
              End for {name}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

const StudentRow = memo(function StudentRow({
  row,
  time,
  isReleased,
  onOpen,
  onAct,
}: {
  row: RoomRow;
  time: string;
  isReleased: boolean;
  onOpen: (username: string) => void;
  onAct: (act: Act) => void;
}) {
  const hasStarted = row.stand === "writing" || row.stand === "handedIn";
  const share = row.questions > 0 ? (row.answered / row.questions) * 100 : 0;
  const noticed = noticedWords(row);
  return (
    // Hundreds of rows, and only those in sight are laid out.
    <li
      className={cn(
        COLUMNS,
        "relative min-h-15 py-2 [contain-intrinsic-size:auto_3.75rem] [content-visibility:auto]",
        "max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto_1.875rem] max-md:items-center max-md:gap-x-2.5 max-md:gap-y-1.5 max-md:py-3",
      )}
    >
      <button
        type="button"
        aria-expanded={false}
        onClick={() => onOpen(row.username)}
        className="min-w-0 cursor-pointer after:absolute after:inset-0"
      >
        <Person row={row} />
      </button>
      <span
        className={cn(
          "text-muted-foreground text-[0.84375rem] max-md:order-4 max-md:col-span-3 max-md:flex max-md:items-center max-md:gap-3",
          !hasStarted && "max-md:hidden",
        )}
      >
        {hasStarted && (
          <>
            <span className="whitespace-nowrap">
              <b className="text-foreground text-[0.9375rem] font-semibold">
                {row.answered}
              </b>{" "}
              of {row.questions}
            </span>
            <span
              aria-hidden
              className="bg-track block h-1 overflow-hidden rounded-full max-md:flex-1 md:mt-1.25"
            >
              <span
                className="bg-foreground block h-full rounded-full"
                style={{ width: `${share}%` }}
              />
            </span>
          </>
        )}
      </span>
      <span
        className={cn(
          "text-muted-foreground text-small leading-[1.35] max-md:order-5 max-md:col-span-3",
          !noticed && "max-md:hidden",
        )}
      >
        {noticed}
      </span>
      <span className="text-right text-[0.90625rem] leading-[1.3] whitespace-nowrap max-md:order-2">
        <span
          className={
            row.stand === "writing" ? "font-semibold" : "text-muted-foreground"
          }
        >
          {time}
        </span>
        {row.stand === "writing" && row.extraMinutes > 0 && (
          <span className="text-muted-foreground block text-[0.8125rem]">
            {row.extraMinutes} more
          </span>
        )}
      </span>
      <span className="relative z-1 max-md:order-3">
        <More row={row} isReleased={isReleased} onAct={onAct} />
      </span>
    </li>
  );
});

const RoomSkeleton = () => (
  <div aria-hidden className={`${PAGE} grid gap-5`}>
    <Skeleton className="h-10 w-64" />
    <Skeleton className="rounded-panel h-24" />
    <Skeleton className="h-10 w-96 max-w-full rounded-full" />
    {[0, 1, 2, 3, 4].map((row) => (
      <Skeleton key={row} className="h-12" />
    ))}
  </div>
);

/** Who writes and what is noticed, while it happens. */
export default function RoomPage({ testId }: { testId: string }) {
  const { room, problem, now, refresh } = useRoom(testId);
  useHeading(room?.title ?? "Test", ALL_TESTS);
  if (problem === "gone")
    return (
      <EmptyState
        thing="hourglass"
        title="There is no room to see"
        className={PAGE}
      >
        The test is still a draft, or it belongs to another course.
      </EmptyState>
    );
  if (!room)
    return problem ? (
      <LoadError onRetry={refresh} className={PAGE} />
    ) : (
      <RoomSkeleton />
    );
  return (
    <Loaded
      testId={testId}
      room={room}
      isOffline={problem === "offline"}
      now={now}
      onDone={refresh}
    />
  );
}

function Loaded({
  testId,
  room,
  isOffline,
  now,
  onDone,
}: {
  testId: string;
  room: Room;
  isOffline: boolean;
  now: () => number;
  onDone: () => void;
}) {
  // Only for the minutes. The rows come from the server.
  useNow(10_000);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [isAll, setIsAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [act, setAct] = useState<Act | null>(null);
  const { counts, rows, isMentor, isReleased, opensAt, closesAt } = room;

  const time = now();
  const isSoon = opensAt !== null && time < opensAt.getTime();
  const isClosed = closesAt !== null && time >= closesAt.getTime();
  const hasStarted = counts.writing + counts.handedIn > 0;
  const isDone = isClosed && counts.writing === 0;
  const absent = counts.notStarted + counts.online;
  const wanted = useDeferredValue(search);
  const found = useMemo(
    () => findRows(rows, filter, wanted),
    [rows, filter, wanted],
  );
  const shown = isAll ? found : found.slice(0, FIRST);
  const waiting = rows.filter(({ waitsSince }) => waitsSince !== null);

  const tabs = [
    { name: "all" as const, label: "All", count: rows.length },
    { name: "writing" as const, label: "Writing", count: counts.writing },
    {
      name: "notStarted" as const,
      label: isClosed ? "Not there" : "Not started",
      count: counts.notStarted,
    },
    { name: "online" as const, label: "Online", count: counts.online },
    { name: "handedIn" as const, label: "Handed in", count: counts.handedIn },
  ].filter(({ name, count }) => name === "all" || count > 0 || name === filter);

  return (
    <div className={PAGE}>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3.5">
        <div className="flex items-center gap-3.25 leading-[1.35]">
          <Ring
            share={
              opensAt && closesAt
                ? (time - opensAt.getTime()) /
                  Math.max(1, closesAt.getTime() - opensAt.getTime())
                : 0
            }
          />
          <div>
            <p className="text-[1.03125rem] font-semibold tracking-[-0.015em]">
              {isSoon
                ? `Opens ${moment(opensAt, new Date(time))}`
                : isClosed
                  ? `Closed at ${moment(closesAt, new Date(time))}`
                  : closesAt &&
                    `Open until ${moment(closesAt, new Date(time))}`}
            </p>
            <p className="text-muted-foreground text-small">
              {isMentor
                ? rows.length === 1
                  ? "Your student"
                  : `Your ${plural(rows.length, "student")}`
                : `${plural(rows.length, "student")}, ${atTime(time)} now`}
            </p>
          </div>
        </div>
        {!isMentor && !isDone && (
          <div className="flex gap-2 max-md:w-full max-md:*:flex-1">
            {!isSoon && (
              <Button
                variant="secondary"
                onClick={() => setAct({ what: "tell" })}
              >
                <MessageCircle className="max-md:hidden" />
                Write to all
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => setAct({ what: "time" })}
            >
              <Clock className="max-md:hidden" />
              More time
            </Button>
            {!isSoon && (
              <Button
                variant="secondary"
                onClick={() => setAct({ what: "end" })}
              >
                End for all
              </Button>
            )}
          </div>
        )}
      </header>
      {isOffline && (
        <Strip
          icon={<WifiOff />}
          className="mt-0 mb-5 w-full max-w-none md:mt-0 md:mb-5 md:w-full"
        >
          <b>No internet.</b> This is how it was a moment ago. The students
          write on.
        </Strip>
      )}
      <Numbers
        items={
          isClosed
            ? [
                count(counts.writing, "is still writing", "are still writing"),
                count(counts.handedIn, "has handed in", "have handed in"),
                count(absent, "was not there", "were not there"),
              ]
            : [
                count(counts.writing, "is writing", "are writing"),
                count(counts.notStarted, "has not started", "have not started"),
                count(
                  counts.online,
                  "is online, not in the test",
                  "are online, not in the test",
                ),
                count(counts.handedIn, "has handed in", "have handed in"),
              ]
        }
      />
      {!hasStarted && !isClosed && (
        <Said
          icon={<Clock />}
          title={isSoon ? "It has not opened yet" : "Nobody has started yet"}
        >
          Students see the rules first, then they press Start.
        </Said>
      )}
      {isDone && (
        <Said
          icon={<Check />}
          title={hasStarted ? "Everybody has handed in" : "Nobody was there"}
          action={
            hasStarted && (
              <Button asChild>
                <Link href={resultsHref(testId)}>See the results</Link>
              </Button>
            )
          }
        >
          {hasStarted
            ? "What can be counted by itself is counted already."
            : "You can give more time or plan it for another day."}
        </Said>
      )}
      <div className="mt-7 lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start lg:gap-7.5">
        <div className="min-w-0 max-lg:order-2">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
            <TabRow<Filter>
              label="Students"
              tabs={tabs}
              value={filter}
              onChange={setFilter}
            />
            <SearchBox
              value={search}
              onChange={setSearch}
              label="Name or roll number"
              className="h-9.5 w-56 max-md:w-full"
            />
          </div>
          <div
            aria-hidden
            className={cn(
              COLUMNS,
              "text-muted-foreground pb-1.5 text-[0.84375rem] max-md:hidden",
            )}
          >
            <span>Roll number</span>
            <span>Answered</span>
            <span>Noticed</span>
            <span className="text-right">Time left</span>
          </div>
          <ul className="border-line divide-line divide-y border-t">
            {shown.map((row) => {
              const words = standWords(row, minutesLeft(row, time), isClosed);
              return row.username === open ? (
                <OpenRow
                  key={row.username}
                  testId={testId}
                  row={row}
                  time={words}
                  isReleased={isReleased}
                  onClose={() => setOpen(null)}
                  onAct={setAct}
                />
              ) : (
                <StudentRow
                  key={row.username}
                  row={row}
                  time={words}
                  isReleased={isReleased}
                  onOpen={setOpen}
                  onAct={setAct}
                />
              );
            })}
          </ul>
          {found.length === 0 && (
            <p className="text-muted-foreground py-6">
              Nobody has this name or number here.
            </p>
          )}
          {found.length > shown.length && (
            <Button
              variant="secondary"
              className="mt-4 w-full"
              onClick={() => setIsAll(true)}
            >
              Show all {found.length.toLocaleString("en-IN")}
            </Button>
          )}
        </div>
        <Side testId={testId} rows={waiting} counts={counts} onDone={onDone} />
      </div>
      {act && (
        <RoomDialog
          act={act}
          testId={testId}
          room={room}
          now={now}
          onClose={() => setAct(null)}
          onDone={() => {
            setAct(null);
            onDone();
          }}
        />
      )}
    </div>
  );
}

const Said = ({
  icon,
  title,
  action,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <section
    data-slot="panel"
    className="bg-panel rounded-panel mt-5.5 flex items-center gap-4 px-5 py-4.5 max-md:flex-wrap"
  >
    <span className="bg-track grid size-11 shrink-0 place-items-center rounded-full [&_svg]:size-5">
      {icon}
    </span>
    <div className="min-w-0 flex-1">
      <h2 className="text-[1.1875rem] leading-tight font-[650] tracking-[-0.025em]">
        {title}
      </h2>
      <p className="text-muted-foreground mt-0.75">{children}</p>
    </div>
    {action}
  </section>
);

/** Who needs the teacher now, and two numbers about this moment. */
function Side({
  testId,
  rows,
  counts,
  onDone,
}: {
  testId: string;
  rows: RoomRow[];
  counts: Room["counts"];
  onDone: () => void;
}) {
  const letIn = api.papers.letIn.useMutation({
    onSuccess: onDone,
    onError: (error) => toast.failed("let the student in", error),
  });
  const right = [
    { name: "Outside the window", value: counts.away },
    { name: "No sign for 90 seconds", value: counts.silent },
  ].filter(({ value }) => value > 0);
  return (
    <aside className="grid gap-4 max-lg:order-1 max-lg:mb-7 max-lg:empty:hidden">
      {rows.length > 0 && (
        <Panel title="Waiting for you" role="status">
          <ul>
            {rows.map((row) => (
              <li
                key={row.username}
                className="flex items-center gap-3 py-2 leading-[1.35]"
              >
                <PersonAvatar accountId={row.id} src={row.image} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.9375rem] font-semibold">
                    {row.name}
                  </p>
                  <p className="text-muted-foreground text-[0.84375rem]">
                    Another device, since {atTime(new Date(row.waitsSince!))}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="bg-track"
                  aria-label={`Let ${row.name} in`}
                  disabled={
                    letIn.isPending && letIn.variables.username === row.username
                  }
                  onClick={() =>
                    letIn.mutate({ testId, username: row.username, minutes: 0 })
                  }
                >
                  Let in
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {right.length > 0 && (
        <Panel title="Right now">
          <Facts items={right} />
        </Panel>
      )}
    </aside>
  );
}
