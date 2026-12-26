"use client";

import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  Lock,
  Maximize,
  MessageCircle,
  Monitor,
  WifiOff,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Exercise, type ExerciseEvent } from "@/components/exercise/Exercise";
import { useKeyboardRoom } from "@/hooks/use-keyboard-room";
import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@tutly/ui/sheet";
import { cn } from "@tutly/utils";
import { marksInWords } from "@tutly/utils/papers";

import type { ShownQuestion } from "./AnswerFields";
import type { Spot } from "./frame";
import { AnswerFields, toggled } from "./AnswerFields";
import {
  atTime,
  LAST_MINUTES,
  Spots,
  Strip,
  TopLine,
  WholePage,
} from "./frame";
import { HandInDialog } from "./HandInDialog";
import type { OpenPaper, TestSession, TestState } from "./session";
import { keyOf, spotsOf } from "./spots";
import { leaveFullScreen } from "./start";
import { useCodeSaved } from "./use-code-saved";
import type { useTestServer } from "./use-writing";
import { useTimeLeft, useWriting } from "./use-writing";
import { createPasteRule, watchLeaving } from "./watch";

const MINUTE = 60_000;

export interface WritingPaper extends OpenPaper {
  title: string;
  parts: (string | null)[];
  questions: ShownQuestion[];
  watch: {
    leaving: boolean;
    fullScreen: boolean;
    noPaste: boolean;
    oneDevice: boolean;
  };
  /** When it was opened first, which can be before this page. */
  startedAt: Date;
}

const many = (count: number, one: string) =>
  `${count} ${count === 1 ? one : `${one}s`}`;

/** The end, in every way it can come. */
function TheEnd({
  state,
  teacher,
  hasCode,
  onClose,
}: {
  state: TestState;
  teacher: string;
  hasCode: boolean;
  onClose: () => void;
}) {
  const { handedIn, late, dropped, unsent, offlineSince } = state;
  if (!handedIn || (unsent > 0 && state.saving === "offline"))
    return offlineSince === null && !handedIn ? (
      <WholePage
        icon={<Clock />}
        title="The time is over"
        waiting="Handing in your test"
      >
        Your answers are on their way.
      </WholePage>
    ) : (
      <WholePage
        icon={<WifiOff />}
        title="The time is over"
        waiting={
          offlineSince !== null && `No internet since ${atTime(offlineSince)}`
        }
      >
        {unsent > 0
          ? `${many(unsent, "answer")} ${unsent === 1 ? "is" : "are"} still on this device, because there is no internet. Leave this page open, ${unsent === 1 ? "it is" : "they are"} sent as soon as it is back.`
          : "There is no internet, but all your answers have arrived. Your test is handed in by itself."}
        {hasCode && " The last saved version of your code counts."}
      </WholePage>
    );

  const close = <Button onClick={onClose}>Close</Button>;
  const when = atTime(handedIn.at);
  if (dropped > 0)
    return (
      <WholePage
        icon={<Check />}
        title={`Your test was handed in at ${when}`}
        action={close}
      >
        That was when you pressed “Hand in”. {many(dropped, "answer")} from
        after that {dropped === 1 ? "was" : "were"} not taken. If you wanted to
        go on, ask whoever runs the test to let you back in.
      </WholePage>
    );
  if (late > 0)
    return (
      <WholePage icon={<Clock />} title="The time is over" action={close}>
        Your test was handed in at {when}. {many(late, "answer")} from the time
        without internet arrived later. {teacher} decides whether{" "}
        {late === 1 ? "it counts" : "they count"}.
      </WholePage>
    );
  return (
    <WholePage
      icon={<Check />}
      title={
        handedIn.by === "teacher"
          ? `${handedIn.teacher ?? "Your teacher"} has ended the test`
          : "The time is over"
      }
      action={close}
    >
      Your test was handed in {handedIn.by === "time" && "by itself "}at {when}.{" "}
      {handedIn.answered} of {handedIn.questions} questions have an answer, and
      all of them have arrived.
    </WholePage>
  );
}

/** Whether the test fills the screen, where that is possible at all. */
function useWholeScreen(isWanted: boolean, onLeave: () => void) {
  const isPossible =
    isWanted && typeof document !== "undefined" && document.fullscreenEnabled;
  const [isWhole, setIsWhole] = useState(
    () =>
      typeof document !== "undefined" && document.fullscreenElement !== null,
  );
  const left = useRef(onLeave);
  useEffect(() => {
    left.current = onLeave;
  });
  useEffect(() => {
    if (!isPossible) return;
    const look = () => {
      const isNow = document.fullscreenElement !== null;
      setIsWhole(isNow);
      if (!isNow) left.current();
    };
    document.addEventListener("fullscreenchange", look);
    return () => document.removeEventListener("fullscreenchange", look);
  }, [isPossible]);
  return !isPossible || isWhole;
}

/** What stands above the question right now. The most urgent thing wins. */
function useStrip({
  state,
  left,
  whole,
  teacher,
  empty,
  onShowEmpty,
  onGoOn,
}: {
  state: TestState;
  left: number;
  /** All the time there is, so that a short test does not start with this. */
  whole: number;
  teacher: string;
  empty: number;
  onShowEmpty: () => void;
  onGoOn: () => void;
}) {
  const [closed, setClosed] = useState({ messages: 0, added: 0 });
  const [isBack, setIsBack] = useState(false);
  const wasOffline = useRef(false);
  const isOffline = state.saving === "offline";
  useEffect(() => {
    if (isOffline) {
      wasOffline.current = true;
      return;
    }
    if (!wasOffline.current || state.saving !== "saved") return;
    wasOffline.current = false;
    setIsBack(true);
    const timer = setTimeout(() => setIsBack(false), 6_000);
    return () => clearTimeout(timer);
  }, [isOffline, state.saving]);

  if (isOffline)
    return state.isHandingIn ? (
      <Strip
        icon={<WifiOff />}
        action={
          <Button
            size="sm"
            variant="secondary"
            className="bg-track"
            onClick={onGoOn}
          >
            Go on writing
          </Button>
        }
      >
        <b>No internet.</b> Your test is handed in as soon as it is back. Leave
        this page open.
      </Strip>
    ) : (
      <Strip icon={<WifiOff />}>
        <b>No internet.</b> Keep writing, everything is kept on this device.
      </Strip>
    );
  const message = state.messages[state.messages.length - 1];
  if (message && state.messages.length > closed.messages)
    return (
      <Strip
        icon={<MessageCircle />}
        onClose={() =>
          setClosed({ ...closed, messages: state.messages.length })
        }
      >
        <b>{teacher}:</b> {message.text}
      </Strip>
    );
  if (state.added > closed.added)
    return (
      <Strip
        icon={<Clock />}
        onClose={() => setClosed({ ...closed, added: state.added })}
      >
        <b>You have {many(state.added - closed.added, "minute")} more.</b> It
        ends at {atTime(state.endsAt)} now.
      </Strip>
    );
  if (left <= MINUTE)
    return (
      <Strip icon={<Clock />}>
        <b>The last minute.</b> Your test is handed in by itself at{" "}
        {atTime(state.endsAt)}.
      </Strip>
    );
  if (left <= LAST_MINUTES * MINUTE && whole > LAST_MINUTES * MINUTE)
    return (
      <Strip
        icon={<Clock />}
        action={
          empty > 0 && (
            <Button
              size="sm"
              variant="secondary"
              className="bg-track max-md:ml-7.5"
              onClick={onShowEmpty}
            >
              Show {empty === 1 ? "it" : "them"}
            </Button>
          )
        }
      >
        <b>{many(Math.ceil(left / MINUTE), "minute")} left.</b>{" "}
        {empty === 0
          ? "Every question has an answer."
          : `${many(empty, "question")} ${empty === 1 ? "is" : "are"} empty.`}
      </Strip>
    );
  if (isBack)
    return (
      <Strip icon={<Check />}>
        <b>The internet is back.</b> Everything is saved.
      </Strip>
    );
  return null;
}

/** Read out by a screen reader, and only at these moments. */
const SPOKEN = [10, 5, 1];

function SpokenTime({ left }: { left: number }) {
  const minutes = Math.ceil(left / MINUTE);
  const said = SPOKEN.find((mark) => minutes === mark);
  return (
    <p className="sr-only" role="status">
      {said ? `${many(said, "minute")} left` : ""}
    </p>
  );
}

/** Beside code there is no room for the list, so it becomes one line. */
function CodeRow({
  spots,
  here,
  isLater,
  onOpen,
  onLater,
}: {
  spots: Spot[];
  here: number;
  isLater: boolean;
  onOpen: (number: number) => void;
  onLater: () => void;
}) {
  const step =
    "hover:text-foreground flex cursor-pointer items-center gap-1 disabled:invisible";
  const isLast = here === spots.length;
  return (
    <nav
      aria-label="All questions"
      className="text-muted-foreground flex h-11 shrink-0 items-center gap-4.5 pr-6 pb-1.5 pl-5 text-[0.90625rem] font-[550]"
    >
      <button
        type="button"
        disabled={here === 1}
        onClick={() => onOpen(here - 1)}
        className={step}
      >
        <ChevronLeft className="size-4.5" aria-hidden />
        {here > 1 && `Question ${here - 1}`}
      </button>
      <span className="flex flex-1 gap-1">
        {spots.map(({ number, isAnswered }) => (
          <button
            key={number}
            type="button"
            aria-label={`Question ${number}, ${isAnswered ? "answered" : "empty"}`}
            aria-current={number === here ? "step" : undefined}
            title={`Question ${number}`}
            onClick={() => onOpen(number)}
            className="group flex h-6 flex-1 cursor-pointer items-center"
          >
            <i
              className={cn(
                "h-1.25 w-full rounded-full transition-colors duration-150",
                number === here
                  ? "bg-foreground"
                  : isAnswered
                    ? "bg-foreground/34 group-hover:bg-foreground/60"
                    : "bg-track group-hover:bg-foreground/60",
              )}
            />
          </button>
        ))}
      </span>
      <button
        type="button"
        aria-pressed={isLater}
        onClick={onLater}
        className={cn(step, "gap-2", isLater && "text-foreground")}
      >
        <Bookmark
          className={cn("size-4.25", isLater && "fill-current")}
          aria-hidden
        />
        For later
      </button>
      {!isLast && (
        <button type="button" onClick={() => onOpen(here + 1)} className={step}>
          Question {here + 1}
          <ChevronRight className="size-4.5" aria-hidden />
        </button>
      )}
    </nav>
  );
}

const EasierOnComputer = ({ oneDevice }: { oneDevice: boolean }) => (
  <p className="text-muted-foreground text-small flex gap-2">
    <Monitor className="mt-0.5 size-4 shrink-0" aria-hidden />
    {oneDevice
      ? "Easier on a computer. To change, ask whoever runs the test."
      : "Easier on a computer. The test goes on there where you are."}
  </p>
);

/** Writing a test: one question, the list, and one line at the top. */
export function WriteTest({
  paper,
  teacher,
  server,
  isTrial = false,
  onDone,
}: {
  paper: WritingPaper;
  teacher: string;
  server: ReturnType<typeof useTestServer>;
  /** A teacher looks at it as a student. */
  isTrial?: boolean;
  /** To the page of the test. */
  onDone: () => void;
}) {
  const { state, session } = useWriting(paper, server);
  if (!state) return null;
  return (
    <Writing
      paper={paper}
      teacher={teacher}
      state={state}
      session={session}
      isTrial={isTrial}
      onDone={onDone}
    />
  );
}

function Writing({
  paper,
  teacher,
  state,
  session,
  isTrial,
  onDone,
}: {
  paper: WritingPaper;
  teacher: string;
  state: TestState;
  session: { readonly current: TestSession | null };
  isTrial: boolean;
  onDone: () => void;
}) {
  const { questions, watch } = paper;
  const [here, setHere] = useState(1);
  const [isListOpen, setIsListOpen] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const left = useTimeLeft(session, state.endsAt);
  const code = useCodeSaved(here, left);
  const [isCodeStuck, setIsCodeStuck] = useState(false);
  const question = questions[here - 1]!;
  const spots = spotsOf(questions, state.answers, state.later);
  const empty = spots.filter(({ isAnswered }) => !isAnswered);
  const isWriting = state.phase === "writing";
  const isLater = state.later.includes(here);
  const isCode = question.kind === "EXERCISE";
  const isPhone = useIsMobile();
  const keyboardRoom = useKeyboardRoom();
  // The exercise reads the clock of the device, which may be wrong.
  const [ahead] = useState(() => Date.now() - paper.now.getTime());
  const deviceEnd = useMemo(
    () => new Date(state.endsAt + ahead),
    [state.endsAt, ahead],
  );

  const report = (event: Parameters<TestSession["report"]>[0]) =>
    session.current?.report(event);
  const isWhole = useWholeScreen(watch.fullScreen && isWriting, () =>
    report({ kind: "leftFullScreen" }),
  );
  useEffect(() => {
    if (!watch.leaving || !isWriting) return;
    return watchLeaving((event) => session.current?.report(event));
  }, [watch.leaving, isWriting, session]);

  const open = (number: number) => {
    if (number < 1 || number > questions.length) return;
    if (number !== here) code.settle();
    setHere(number);
    setIsListOpen(false);
    top.current?.closest("main")?.scrollTo({ top: 0 });
    top.current?.focus({ preventScroll: true });
  };
  const answer = (given: Parameters<TestSession["answer"]>[1]) =>
    session.current?.answer(here, given);
  const forLater = () => session.current?.markForLater(here, !isLater);
  const goNext = () =>
    here < questions.length ? open(here + 1) : setIsAsking(true);

  useEffect(() => {
    if (!isWriting) leaveFullScreen();
  }, [isWriting]);

  const press = useRef<(event: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    press.current = (event) => {
      if (!isWriting || !isWhole || isAsking || isListOpen) return;
      const key = keyOf(event, question.options?.length ?? 0);
      if (!key) return;
      event.preventDefault();
      if (key.do === "choose")
        answer(toggled(question, state.answers[here] ?? null, key.place));
      else if (key.do === "next") goNext();
      else if (key.do === "back") open(here - 1);
      else forLater();
    };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => press.current(event);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const [pasting] = useState(() => createPasteRule(watch.noPaste));
  const copied = () =>
    pasting.copied(String(document.getSelection()) || selectedIn());
  const pasted = (
    event: React.ClipboardEvent | React.DragEvent,
    text: string,
  ) => {
    // The editor for code has the same rule and reports itself.
    if ((event.target as HTMLElement).closest(".cm-editor")) return;
    const { isStopped, event: noted } = pasting.pasted(text);
    if (isStopped) event.preventDefault();
    if (noted) report({ ...noted, question: here });
  };

  const whole = Math.max(1, state.endsAt - paper.startedAt.getTime());
  const strip = useStrip({
    state,
    left,
    whole,
    teacher,
    empty: empty.length,
    onShowEmpty: () => empty[0] && open(empty[0].number),
    onGoOn: () => session.current?.goOnWriting(),
  });

  if (state.phase === "elsewhere")
    return (
      <WholePage
        icon={<Copy />}
        title="Your test is open in another window"
        action={
          <Button variant="secondary" onClick={() => location.reload()}>
            Go on here instead
          </Button>
        }
      >
        It goes on over there, with all your answers. This page can be closed.
      </WholePage>
    );
  // Whoever handed it in knows that, and goes on to the page of the test.
  if (
    state.phase === "done" &&
    state.handedIn?.by === "student" &&
    state.dropped === 0
  )
    return <Leave onLeave={onDone} />;
  if (state.phase === "over" || state.phase === "done")
    return (
      <TheEnd
        state={state}
        teacher={teacher}
        hasCode={questions.some(({ kind }) => kind === "EXERCISE")}
        onClose={onDone}
      />
    );

  const line = (
    <TopLine
      title={paper.title}
      left={left}
      whole={whole}
      saving={isCodeStuck ? "offline" : state.saving}
      {...(isWhole && {
        onList: () => setIsListOpen(true),
        onHandIn: isTrial ? undefined : () => setIsAsking(true),
      })}
    />
  );
  if (!isWhole)
    return (
      <WholePage
        top={line}
        icon={<Maximize />}
        title="Your test is not on the whole screen"
        action={
          <Button
            onClick={() => void document.documentElement.requestFullscreen()}
          >
            Back to the whole screen
          </Button>
        }
      >
        The clock goes on. Your answers are saved, and that you left it is on
        the list.
      </WholePage>
    );

  const where = [
    paper.parts[question.part],
    `Question ${here} of ${questions.length}`,
    marksInWords(question.points),
    question.wrong &&
      `minus ${marksInWords(question.wrong).toLowerCase()} if wrong`,
  ]
    .filter(Boolean)
    .join(" · ");
  const list = (
    <Spots spots={spots} parts={paper.parts} here={here} onOpen={open} />
  );
  const steps = {
    isFirst: here === 1,
    isLast: here === questions.length,
    isLater,
    onBack: () => open(here - 1),
    onLater: forLater,
    onNext: goNext,
  };
  const onExercise = (event: ExerciseEvent) => {
    if (event.kind === "saved") answer("saved");
    if (event.kind === "saved" || event.kind === "notSaved")
      setIsCodeStuck(event.kind === "notSaved");
    if (event.kind === "paste") report({ ...event, question: here });
  };

  return (
    <div
      ref={top}
      tabIndex={-1}
      className={cn(
        "flex min-h-full flex-col outline-none",
        isCode && "h-full",
      )}
      // The signs of the code then stand right above the keyboard.
      style={
        isCode && keyboardRoom
          ? { height: keyboardRoom, minHeight: 0 }
          : undefined
      }
      onCopy={copied}
      onCut={copied}
      onPasteCapture={(event) =>
        pasted(event, event.clipboardData.getData("text"))
      }
      onDropCapture={(event) =>
        pasted(event, event.dataTransfer.getData("text"))
      }
    >
      {line}
      <SpokenTime left={left} />
      {isTrial ? (
        <Strip
          icon={<Eye />}
          action={
            <Button
              size="sm"
              variant="secondary"
              className="bg-track"
              onClick={onDone}
            >
              Back to the test
            </Button>
          }
        >
          <b>You are trying it as a student.</b> Nothing is stored and nobody
          sees it.
        </Strip>
      ) : (
        strip
      )}
      {isCode ? (
        <>
          {isPhone ? (
            <div aria-hidden className="h-3 shrink-0" />
          ) : (
            <CodeRow
              spots={spots}
              here={here}
              isLater={isLater}
              onOpen={open}
              onLater={forLater}
            />
          )}
          <div className="min-h-0 flex-1">
            <Exercise
              key={question.exerciseId}
              ref={code.work}
              id={question.exerciseId!}
              endsAt={deviceEnd}
              noPaste={watch.noPaste}
              intro={
                <>
                  {isPhone && <EasierOnComputer oneDevice={watch.oneDevice} />}
                  <p className="text-muted-foreground mt-2 mb-1.5 text-[0.90625rem]">
                    {where}
                  </p>
                </>
              }
              onEvent={onExercise}
            />
          </div>
          {isPhone && !keyboardRoom && <Steps {...steps} inFlow />}
        </>
      ) : (
        <div className="mx-auto w-full max-w-297 items-start gap-14 px-4 pt-6 pb-28 md:grid md:grid-cols-[minmax(0,1fr)_18.25rem] md:px-7 md:py-10">
          <div className="min-w-0 md:max-w-180">
            <article key={here}>
              <p className="text-muted-foreground text-[0.90625rem]">{where}</p>
              <AnswerFields
                question={question}
                given={state.answers[here] ?? null}
                onChange={answer}
              />
            </article>
            {!keyboardRoom && <Steps {...steps} />}
          </div>
          <aside
            aria-label="All questions"
            className="bg-panel rounded-panel px-5 pt-4.5 pb-5 max-md:hidden"
          >
            <h2 className="text-base font-semibold tracking-[-0.015em]">
              Questions
            </h2>
            <div className={cn(paper.parts.length === 1 && "mt-3")}>{list}</div>
          </aside>
        </div>
      )}
      <Sheet open={isListOpen} onOpenChange={setIsListOpen}>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="rounded-t-dialog max-h-[85dvh] gap-0 overflow-y-auto px-5 pb-8"
        >
          <SheetHeader className="px-0 pb-1">
            <SheetTitle className="text-title">Questions</SheetTitle>
          </SheetHeader>
          {list}
        </SheetContent>
      </Sheet>
      <HandInDialog
        isOpen={isAsking}
        onClose={() => setIsAsking(false)}
        left={left}
        spots={spots}
        onOpen={open}
        onHandIn={async () => {
          const unsaved = await code.unsaved();
          if (unsaved.length > 0) return unsaved;
          setIsAsking(false);
          if (!isTrial) void session.current?.handIn();
          return [];
        }}
      />
    </div>
  );
}

function Leave({ onLeave }: { onLeave: () => void }) {
  const leave = useRef(onLeave);
  useEffect(() => leave.current(), []);
  return null;
}

/** Selected text of a field is no selection of the document. */
function selectedIn() {
  const field = document.activeElement;
  if (
    !(field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement)
  )
    return "";
  return field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0);
}

function Steps({
  isFirst,
  isLast,
  isLater,
  inFlow = false,
  onBack,
  onLater,
  onNext,
}: {
  isFirst: boolean;
  isLast: boolean;
  isLater: boolean;
  /** Below something that scrolls by itself, instead of over the page. */
  inFlow?: boolean;
  onBack: () => void;
  onLater: () => void;
  onNext: () => void;
}) {
  return (
    <footer
      className={cn(
        "bg-background border-line z-10 flex shrink-0 items-center justify-between max-md:border-t max-md:px-4 max-md:pt-2.5 max-md:pb-[calc(env(safe-area-inset-bottom)+1.25rem)] md:mt-9 [&_button]:h-12 md:[&_button]:h-11.5",
        !inFlow && "max-md:fixed max-md:inset-x-0 max-md:bottom-0",
      )}
    >
      <Button
        variant="secondary"
        disabled={isFirst}
        onClick={onBack}
        className="pr-5.5 !pl-3.5"
      >
        <ChevronLeft />
        Back
      </Button>
      <button
        type="button"
        aria-pressed={isLater}
        onClick={onLater}
        className={cn(
          "max-md:bg-soft flex cursor-pointer items-center justify-center gap-2 rounded-full font-[550] max-md:w-12 md:px-4",
          isLater ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <Bookmark
          className={cn("size-4.5", isLater && "fill-current")}
          aria-hidden
        />
        <span className="max-md:sr-only">For later</span>
      </button>
      <Button
        onClick={onNext}
        className="min-w-37.5 !pr-3.5 pl-5.5 md:min-w-30"
      >
        {isLast ? "Hand in" : "Next"}
        <ChevronRight />
      </Button>
    </footer>
  );
}

/** A second device while only one is allowed. It goes on by itself. */
export function WaitingForTeacher({
  teacher,
  since,
}: {
  teacher: string;
  since: Date;
}) {
  return (
    <WholePage
      icon={<Lock />}
      title="Ask your teacher to let you in"
      waiting={`Waiting since ${atTime(since)}`}
    >
      You started on another device. {teacher} sees that you are waiting. This
      page goes on by itself.
    </WholePage>
  );
}
