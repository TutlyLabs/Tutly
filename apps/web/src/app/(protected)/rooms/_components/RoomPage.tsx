"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CloudOff,
  Coffee,
  DoorOpen,
  Flag,
  Lock,
  LogOut,
  Moon,
  Play,
  UserPlus,
  UsersRound,
} from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { Chat } from "@/components/rooms/Chat";
import { InviteDialog, InvitePanel } from "@/components/rooms/Invite";
import type { Reported } from "@/components/rooms/Report";
import { ReportFromRoom } from "@/components/rooms/Report";
import type { OpenRoom } from "@/components/rooms/RoomProvider";
import {
  phaseOf,
  useHere,
  useOwnRound,
  useRoom,
  useServerNow,
} from "@/components/rooms/RoomProvider";
import { RoundClock } from "@/components/rooms/RoundClock";
import type { SeatAtTable } from "@/components/rooms/Table";
import { Table } from "@/components/rooms/Table";
import { ChatLater, Work } from "@/components/rooms/Work";
import { AnswerButtons, useSubject } from "@/components/focus/Answer";
import { RoomSounds } from "@/components/focus/Sounds";
import { doneWords, questionWords } from "@/components/focus/words";
import { useHeading } from "@/components/shell/heading";
import { changeFocusSettings, useFocusSettings } from "@/lib/focus/settings";
import { unlockSound } from "@/lib/focus/sound";
import type { Timer } from "@/lib/focus/timer";
import { useFocusActions, useTimer } from "@/lib/focus/use-focus";
import { ROOMS } from "@/lib/rooms/hrefs";
import { leaveSeat, takeSeat } from "@/lib/rooms/seat";
import { firstName, togetherWords } from "@/lib/rooms/words";
import { timeOfDay } from "@/lib/when";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import type { RoomPhase } from "@tutly/utils/rooms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/load-error";
import { Panel } from "@tutly/ui/panel";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import { Progress } from "@tutly/ui/progress";
import { Skeleton } from "@tutly/ui/skeleton";
import { Stepper } from "@tutly/ui/stepper";
import { toast } from "@tutly/ui/toast";
import { useOffline } from "@tutly/ui/use-offline";
import { cn } from "@tutly/utils";

const MOST_PEOPLE = 8;
const TOP =
  "grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_21.75rem]";

export default function RoomPage() {
  const roomId = useSearchParams().get("id") ?? "";
  const here = useHere();
  const isLive = here?.seat.roomId === roomId && here.isLive;
  const { data, error, refetch } = useRoom(roomId || null, isLive);
  useHeading(data?.name ?? "Rooms", ROOMS);
  const isOpen = data ? !data.isClosed : false;
  const isGone = !roomId || error?.data?.code === "NOT_FOUND";

  // Opening the page is sitting down.
  useEffect(() => {
    if (isGone || (data && !isOpen)) leaveSeat(roomId);
    else if (isOpen) takeSeat(roomId);
  }, [isOpen, isGone, data, roomId]);

  if (isGone) return <Gone roomId={roomId} />;
  if (data?.isClosed)
    return <Closed opensAt={data.opensAt} isAgeKnown={data.isAgeKnown} />;
  if (data) return <Room room={data} />;
  if (error) return <LoadError onRetry={() => void refetch()} />;
  return (
    <div className={TOP}>
      <Skeleton className="rounded-panel h-160" />
      <Skeleton className="rounded-panel h-160 max-lg:hidden" />
    </div>
  );
}

/** At night, for students under 18. */
function Closed({
  opensAt,
  isAgeKnown,
}: {
  opensAt: Date;
  isAgeKnown: boolean;
}) {
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel grid min-h-125 place-content-center justify-items-center px-6 py-12 text-center"
    >
      <span className="bg-track mb-5 grid size-14 place-items-center rounded-full">
        <Moon className="size-6.5" aria-hidden />
      </span>
      <h2 className="text-section text-xl font-[650]">
        The room opens again at {timeOfDay(opensAt)}
      </h2>
      <p className="text-muted-foreground mt-1.5 max-w-90 leading-[1.5]">
        {isAgeKnown
          ? "After 10 pm rooms are closed for everybody under 18. Your college can change that. What you did today is kept."
          : "After 10 pm rooms are closed for everybody under 18, and we do not know your age. What you did today is kept."}
      </p>
      <Button asChild variant="secondary" className="bg-track mt-6">
        {isAgeKnown ? (
          <Link href="/dashboard">Plan tomorrow</Link>
        ) : (
          <Link href="/profile">Add your birthday</Link>
        )}
      </Button>
    </section>
  );
}

/** Taken out, left, or never in it. Only the first two learn more. */
function Gone({ roomId }: { roomId: string }) {
  const { data: past } = api.rooms.past.useQuery(undefined, {
    enabled: roomId !== "",
  });
  const [about, setAbout] = useState<Reported | null>(null);
  const room = past?.find(({ id }) => id === roomId);
  const back = (
    <Button asChild variant={room ? "secondary" : "default"}>
      <Link href={ROOMS}>All rooms</Link>
    </Button>
  );
  if (!room)
    return (
      <EmptyPage thing="memo" title="This room is not here" action={back}>
        It is closed, or you are not in it.
      </EmptyPage>
    );
  return (
    <>
      <EmptyPage
        thing="memo"
        title={
          room.isOut
            ? `You were taken out of ${room.name}`
            : `You have left ${room.name}`
        }
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {back}
            <Button
              variant="secondary"
              onClick={() => setAbout({ roomId: room.id })}
            >
              <Flag />
              Report
            </Button>
          </div>
        }
      >
        {room.isOut
          ? "What you worked is kept. Did somebody treat you badly? Your college wants to know."
          : "What you worked is kept."}
      </EmptyPage>
      <ReportFromRoom about={about} onClose={() => setAbout(null)} />
    </>
  );
}

function seatsOf(
  room: OpenRoom,
  meId: string,
  phase: RoomPhase,
  isResting: boolean,
): SeatAtTable[] {
  const isRunning = phase === "RUNS";
  const isAhead = room.startsAt !== null && !isRunning;
  const shown = room.people.filter(
    ({ id, seat, coming }) =>
      id === meId || seat !== "AWAY" || (isAhead && coming !== false),
  );
  const seats = shown.map((person): SeatAtTable => {
    const { id, name, image, seat, doing, coming } = person;
    const isYou = id === meId;
    const isIn = isYou || seat !== "AWAY";
    const waits =
      phase === "RUNS" ? "Working" : phase === "WAITING" ? "Waiting" : "Here";
    return {
      id,
      name,
      image,
      isYou,
      state: !isIn
        ? "PALE"
        : seat === "BREAK" || (isYou && isResting)
          ? "BREAK"
          : "IN",
      what: isIn ? (doing ?? waits) : coming ? "Is coming" : "Invited",
    };
  });
  seats.sort((a, b) => Number(b.isYou) - Number(a.isYou));
  // Before the first round up to four seats. Later nobody sits alone.
  const isFree = seats.length < (phase === "WAITING" ? 4 : 2);
  if (isFree && room.people.length < MOST_PEOPLE)
    seats.splice(Math.ceil((seats.length + 1) / 2), 0, {
      id: null,
      state: "PALE",
    });
  return seats;
}

function Room({ room }: { room: OpenRoom }) {
  const { id: roomId } = room;
  const { user } = useAuthSession();
  const router = useRouter();
  const utils = api.useUtils();
  const here = useHere();
  const now = useServerNow();
  const isOffline = useOffline();
  const own = useTimer();
  const { pause } = useFocusActions();
  const { join, back } = useOwnRound(room);
  const { minutes, rest } = useFocusSettings();
  const [isInviting, setInviting] = useState(false);
  const [about, setAbout] = useState<Reported | null>(null);
  const [outId, setOutId] = useState<string | null>(null);

  const meId = user?.id ?? "";
  const by = firstName(user?.name ?? "");
  const phase = phaseOf(room, now);
  const isRunning = phase === "RUNS";
  const isHost = room.hostId === meId;
  const isResting =
    isRunning && own?.session.roomId === roomId && own.phase === "PAUSED";
  const isFull = room.people.length >= MOST_PEOPLE;
  const refresh = () => utils.rooms.get.invalidate({ roomId });
  const failed = (doing: string) => ({
    onSuccess: refresh,
    onError: (error: unknown) => toast.failed(doing, error),
  });
  const start = api.rooms.start.useMutation(failed("start the round"));
  const end = api.rooms.end.useMutation(failed("end the round"));
  const setSound = api.rooms.setSound.useMutation(failed("change the sound"));
  const takeOut = api.rooms.takeOut.useMutation(failed("take them out"));
  const getUp = api.rooms.getUp.useMutation();

  const seat = here?.seat.roomId === roomId ? here.seat : null;
  const menuOf = (id: string, face: React.ReactNode) => {
    const person = room.people.find((one) => one.id === id);
    if (!person) return face;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={person.name}
          className="block cursor-pointer rounded-full"
        >
          {face}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-57.5">
          <DropdownMenuLabel className="leading-[1.3]">
            <b className="block font-semibold">{person.name}</b>
            {person.doing && (
              <span className="text-muted-foreground text-sm font-normal">
                {person.doing}
              </span>
            )}
          </DropdownMenuLabel>
          {isHost && (
            <DropdownMenuItem onSelect={() => setOutId(id)}>
              <DoorOpen />
              Take out of the room
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setAbout({ roomId, userId: id })}>
            <Flag />
            Report
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const FOOT =
    "max-md:bg-soft max-md:h-11.5 max-md:flex-auto max-md:gap-1.5 max-md:px-1.5! max-md:text-sm";
  const restsUntil =
    room.timer && phase === "REST"
      ? new Date(room.timer.endsAt.getTime() + room.timer.restSec * 1000)
      : null;
  return (
    <div className="mx-auto max-w-[73.5rem]">
      {isOffline && (
        <p
          role="status"
          data-offline-note
          className="text-muted-foreground text-small mb-3 flex items-start gap-1.75"
        >
          <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden />
          No connection. Your timer goes on, and you hear from the others when
          you are back.
        </p>
      )}
      <div className={TOP}>
        <section
          aria-label={room.name}
          className="md:bg-panel rounded-panel flex flex-col md:min-h-160 md:p-4"
        >
          <Table
            seats={seatsOf(room, meId, phase, isResting)}
            onFree={() => setInviting(true)}
            menuOf={menuOf}
          >
            <RoundClock room={room} minutes={minutes} />
          </Table>
          <footer className="flex justify-center gap-2 max-md:mt-2 max-md:gap-1.5">
            <Button
              variant="secondary"
              className={FOOT}
              onClick={() => {
                leaveSeat(roomId);
                getUp.mutate({ roomId });
                router.push(ROOMS);
              }}
            >
              <LogOut />
              Leave
            </Button>
            {isRunning && (isResting || own?.phase === "RUNS") && (
              <Button
                variant={isResting ? "default" : "secondary"}
                className={cn(FOOT, isResting && "max-md:bg-foreground")}
                onClick={isResting ? back : pause}
              >
                {isResting ? <Play className="fill-current" /> : <Coffee />}
                {isResting ? "Go on" : "Take a break"}
              </Button>
            )}
            {!isRunning && phase !== "REST" && isHost ? (
              <Button
                className="max-md:h-11.5 max-md:flex-1"
                disabled={start.isPending || isOffline}
                onClick={() => {
                  unlockSound();
                  start.mutate({ roomId, minutes, rest });
                }}
              >
                <Play className="fill-current" />
                {phase === "READY" ? "Next round" : "Start now"}
              </Button>
            ) : (
              <Button
                variant="secondary"
                className={FOOT}
                disabled={isFull}
                onClick={() => setInviting(true)}
              >
                {isFull ? <UsersRound /> : <UserPlus />}
                {isFull ? "Full, 8 of 8" : "Invite"}
              </Button>
            )}
          </footer>
        </section>

        <Panel className="flex flex-col max-lg:mt-2">
          {phase === "RUNS" ? (
            <>
              {seat && <Work seat={seat} now={now} onChoose={join} />}
              {room.timer && <ChatLater at={room.timer.endsAt} />}
              <RoomSounds
                sound={room.sound?.name ?? null}
                onChange={(sound) => setSound.mutate({ roomId, sound })}
              />
            </>
          ) : phase === "WAITING" ? (
            <>
              <InvitePanel room={room} by={by} now={now} />
              <div className="border-track mt-4.5 flex flex-1 flex-col border-t pt-4.5">
                {seat && <Work seat={seat} now={now} onChoose={join} />}
                {isHost && <Lengths minutes={minutes} rest={rest} />}
              </div>
            </>
          ) : (
            <>
              {own?.session.roomId === roomId && <Finished timer={own} />}
              <Chat
                room={room}
                meId={meId}
                until={restsUntil && `until ${timeOfDay(restsUntil)}`}
              />
              {isHost && phase === "READY" && (
                <Lengths minutes={minutes} rest={rest} />
              )}
            </>
          )}
        </Panel>
      </div>

      <Together room={room} now={now} />

      <footer className="text-muted-foreground mt-4.5 flex justify-between gap-x-6 gap-y-3 text-[0.84375rem] max-md:flex-col">
        <p className="flex items-start gap-1.75">
          <Lock className="mt-0.5 size-3.75 shrink-0" aria-hidden />
          Only friends with the link. They see your name, your picture and what
          you work on.
        </p>
        <p className="flex gap-5 *:flex *:cursor-pointer *:items-center *:gap-1.75">
          {isHost && isRunning && (
            <button
              type="button"
              onClick={() => end.mutate({ roomId })}
              className="hover:text-foreground"
            >
              <Coffee className="size-3.75" aria-hidden />
              Break for all
            </button>
          )}
          <button
            type="button"
            onClick={() => setAbout({ roomId })}
            className="hover:text-foreground"
          >
            <Flag className="size-3.75" aria-hidden />
            Report
          </button>
        </p>
      </footer>

      <InviteDialog
        isOpen={isInviting}
        onClose={() => setInviting(false)}
        room={room}
        by={by}
        now={now}
      />
      <ReportFromRoom about={about} onClose={() => setAbout(null)} />
      <TakeOut
        name={room.people.find(({ id }) => id === outId)?.name}
        onClose={() => setOutId(null)}
        onConfirm={() => {
          if (outId) takeOut.mutate({ roomId, userId: outId });
          setOutId(null);
        }}
      />
    </div>
  );
}

/** The question of the own timer. Elsewhere it hangs below the small one. */
function Finished({ timer }: { timer: Timer }) {
  const { subject, asks } = useSubject(timer);
  if (!asks) return null;
  return (
    <div className="border-track mb-4.5 border-b pb-4.5">
      <p role="status" className="leading-[1.45]">
        <b className="block font-semibold">{doneWords(timer)}</b>
        <span className="text-muted-foreground text-[0.90625rem]">
          {questionWords(subject)}
        </span>
      </p>
      <AnswerButtons subject={subject} className="mt-3 *:flex-1" />
    </div>
  );
}

function TakeOut({
  name,
  onClose,
  onConfirm,
}: {
  name: string | undefined;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const first = firstName(name ?? "");
  return (
    <Dialog open={name !== undefined} onOpenChange={(on) => !on && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Take {first} out?</DialogTitle>
          <DialogDescription className="text-base">
            {first} cannot come back, with this link or a new one.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onConfirm}>Take out</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Of the next round. Only the host has them. */
function Lengths({ minutes, rest }: { minutes: number; rest: number }) {
  const ROW = "flex items-center justify-between gap-3";
  return (
    <div className="mt-auto grid gap-2.5 pt-5">
      <div className={ROW}>
        <span className="font-semibold">Round</span>
        <Stepper
          label="Round"
          value={minutes}
          min={5}
          max={120}
          step={5}
          unit="min"
          onChange={(next) => changeFocusSettings({ minutes: next })}
        />
      </div>
      <div className={ROW}>
        <span className="font-semibold">Break</span>
        <Stepper
          label="Break"
          value={rest}
          min={5}
          max={30}
          step={5}
          unit="min"
          onChange={(next) => changeFocusSettings({ rest: next })}
        />
      </div>
    </div>
  );
}

const COUNTS = [
  "",
  "",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
];

/** One number that belongs to all. */
function Together({ room, now }: { room: OpenRoom; now: Date }) {
  const { together, doneTonight, people, isMaker, id: roomId } = room;
  const { minutes, goalHours } = together;
  const isNew = minutes === 0 && doneTonight === 0;
  const isEvening = Number(timeOfDay(now).split(":")[0]) % 12 >= 5;
  const isTonight = isEvening && timeOfDay(now).endsWith("pm");
  const count = COUNTS[people.length];
  return (
    <Panel className="mt-4 grid gap-x-12 gap-y-4.5 px-4.5 md:grid-cols-[minmax(0,1fr)_auto] md:px-6">
      <div>
        <h2 className="mb-1 flex items-center justify-between text-base font-semibold tracking-[-0.015em]">
          {isNew ? "Your goal for the week" : "This week, together"}
          {isMaker && <Goal roomId={roomId} goalHours={goalHours} />}
        </h2>
        <p className="text-lg font-[650] tracking-[-0.02em]">
          {isNew ? `${goalHours} hours` : togetherWords(minutes, goalHours)}
        </p>
        {isNew ? (
          <p className="text-muted-foreground mt-0.5 text-[0.90625rem]">
            {count ? `You ${count}, together.` : "Together with your friends."}
          </p>
        ) : (
          <Progress
            className="mt-2.5"
            label="This week, together"
            value={minutes}
            max={goalHours * 60}
          />
        )}
      </div>
      {!isNew && (
        <div className="md:px-6">
          <h2 className="mb-1 text-base font-semibold tracking-[-0.015em]">
            {isTonight ? "Tonight" : "Today"}
          </h2>
          <p className="text-lg font-[650] tracking-[-0.02em]">
            {doneTonight === 1 ? "1 thing done" : `${doneTonight} things done`}
          </p>
        </div>
      )}
    </Panel>
  );
}

function Goal({ roomId, goalHours }: { roomId: string; goalHours: number }) {
  const utils = api.useUtils();
  const [hours, setHours] = useState(goalHours);
  const change = api.rooms.change.useMutation({
    onSuccess: () => utils.rooms.get.invalidate({ roomId }),
    onError: (error) => toast.failed("change the goal", error),
  });
  return (
    <Popover
      onOpenChange={(isOpen) => {
        if (isOpen) setHours(goalHours);
        else if (hours !== goalHours)
          change.mutate({ roomId, goalHours: hours });
      }}
    >
      <PopoverTrigger className="text-muted-foreground hover:text-foreground cursor-pointer text-sm font-normal tracking-normal underline underline-offset-3">
        Change
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-3">
        <Stepper
          label="Hours in a week"
          value={hours}
          min={5}
          max={200}
          step={5}
          unit="hours"
          onChange={setHours}
        />
      </PopoverContent>
    </Popover>
  );
}
