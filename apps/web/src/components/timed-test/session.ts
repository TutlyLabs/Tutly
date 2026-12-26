import type { Given } from "@tutly/utils/papers";

/** What the server knows and gives back. Times are its own. */
export interface OpenPaper {
  sittingId: string;
  now: Date;
  endsAt: Date;
  answers: Record<string, Given | null>;
  later: number[];
  messages: Message[];
}

export interface Message {
  at: string;
  text: string;
}

export interface HandedIn {
  at: Date;
  by: "student" | "time" | "teacher" | null;
  teacher: string | null;
  answered: number;
  questions: number;
}

export interface TestEvent {
  kind: "left" | "returned" | "leftFullScreen" | "paste" | "offline";
  seconds?: number;
  length?: number;
  isBlocked?: boolean;
  question?: number;
}

export interface Changes {
  answers?: Record<string, Given | null>;
  later?: number[];
  events?: TestEvent[];
}

type Saved =
  | { state: "SAVED"; now: Date; endsAt: Date; messages: Message[] }
  | { state: "HANDED_IN"; handedIn: HandedIn }
  | { state: "ELSEWHERE" };

export interface TestServer {
  save(input: { changes: Changes }): Promise<Saved>;
  handIn(input: { changes: Changes; isTimeOver: boolean }): Promise<Saved>;
  sendLate(input: {
    answers: Record<string, { given: Given | null; writtenAt: Date }>;
    offlineSince: Date | null;
  }): Promise<{ answers: number; handedIn: HandedIn }>;
}

/** What is not on the server yet. Kept on the device, so a crash loses nothing. */
export interface Unsent {
  sittingId: string;
  answers: Record<string, Given | null>;
  later: number[] | null;
  /** When each answer was written. Times follow the clock of the server. */
  times: Record<string, number>;
  offlineSince: number | null;
}

export interface Keeper {
  read(): Unsent | null;
  write(unsent: Unsent | null): void;
}

export interface TestState {
  /** `over`: nothing can be written any more, but the server has not said so. */
  phase: "writing" | "over" | "elsewhere" | "done";
  answers: Record<string, Given | null>;
  later: number[];
  saving: "saved" | "saving" | "offline";
  /** Answers that are only on this device. */
  unsent: number;
  offlineSince: number | null;
  /** The student wants to hand in, and it is on its way. */
  isHandingIn: boolean;
  endsAt: number;
  messages: Message[];
  /** Minutes that were added while the page was open. */
  added: number;
  handedIn: HandedIn | null;
  /** Answers that came too late and wait for a teacher. */
  late: number;
  /** Written after the student had handed in, so they were not taken. */
  dropped: number;
}

const PAUSE_MS = 700;
/** Also tells the teacher that the page is still open. */
const HEARTBEAT_MS = 15_000;
const RETRY_MS = [2_000, 4_000, 8_000];
const LATE_RETRY_MS = 5_000;
const MINUTE = 60_000;

/** Sent in one go, whatever the length of the test. */
const MOST_EVENTS = 50;

/** What did not arrive in time, as `sendLate` takes it. */
export const lateFrom = ({ answers, times, offlineSince }: Unsent) => ({
  answers: Object.fromEntries(
    Object.entries(answers).map(([number, given]) => [
      number,
      { given, writtenAt: new Date(times[number] ?? Date.now()) },
    ]),
  ),
  offlineSince: offlineSince === null ? null : new Date(offlineSince),
});

/**
 * Everything about writing a test that is not to be seen: saving, going on
 * without internet, the clock and the end. `clock` must not jump when somebody
 * changes the time of the device.
 */
export function createSession({
  paper,
  server,
  keeper,
  clock = () => performance.now(),
  onChange,
}: {
  paper: OpenPaper;
  server: TestServer;
  keeper: Keeper;
  clock?: () => number;
  onChange: (state: TestState) => void;
}) {
  let offset = paper.now.getTime() - clock();
  const now = () => clock() + offset;

  const kept = keeper.read();
  const own = kept?.sittingId === paper.sittingId ? kept : null;
  let unsent: Unsent = own ?? {
    sittingId: paper.sittingId,
    answers: {},
    later: null,
    times: {},
    offlineSince: null,
  };
  let events: TestEvent[] = [];
  let state: TestState = {
    phase: "writing",
    answers: { ...paper.answers, ...unsent.answers },
    later: unsent.later ?? paper.later,
    saving: "saved",
    unsent: Object.keys(unsent.answers).length,
    offlineSince: null,
    isHandingIn: false,
    endsAt: paper.endsAt.getTime(),
    messages: paper.messages,
    added: 0,
    handedIn: null,
    late: 0,
    dropped: 0,
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;
  let failures = 0;
  let wantsHandIn: { isTimeOver: boolean } | null = null;
  let isStopped = false;
  let isClosed = false;
  let late: "waits" | "onItsWay" | null = null;

  const set = (changes: Partial<TestState>) => {
    state = {
      ...state,
      ...changes,
      unsent: Object.keys(unsent.answers).length,
      offlineSince: unsent.offlineSince,
      isHandingIn: wantsHandIn?.isTimeOver === false,
    };
    onChange(state);
  };
  const hasUnsent = () =>
    Object.keys(unsent.answers).length > 0 || unsent.later !== null;
  const keep = () => keeper.write(hasUnsent() ? unsent : null);

  const plan = (ms: number) => {
    clearTimeout(timer);
    if (!isStopped) timer = setTimeout(() => void flush(), ms);
  };

  const planEnd = () => {
    clearTimeout(endTimer);
    if (isStopped) return;
    const left = state.endsAt - now();
    // Longer waits than a day would overflow, and the end may move.
    endTimer = setTimeout(
      () => {
        if (state.endsAt - now() > 0) return planEnd();
        wantsHandIn = { isTimeOver: true };
        set({ phase: "over" });
        void flush();
      },
      Math.min(Math.max(left, 0), 6 * 60 * MINUTE),
    );
  };

  function stop() {
    isStopped = true;
    clearTimeout(timer);
    clearTimeout(endTimer);
  }

  /** Takes out what has arrived, and keeps what was changed meanwhile. */
  function arrived(sent: Changes) {
    const answers = { ...unsent.answers };
    for (const [number, given] of Object.entries(sent.answers ?? {}))
      if (answers[number] === given) delete answers[number];
    unsent = {
      ...unsent,
      answers,
      later: unsent.later === sent.later ? null : unsent.later,
    };
    events = events.slice(sent.events?.length ?? 0);
    keep();
  }

  async function sendLate() {
    clearTimeout(timer);
    late = "onItsWay";
    try {
      const { answers, handedIn } = await server.sendLate(lateFrom(unsent));
      late = null;
      unsent = { ...unsent, answers: {} };
      keeper.write(null);
      set({ late: answers, handedIn, saving: "saved" });
    } catch {
      late = "waits";
      set({ saving: "offline" });
      if (!isClosed) timer = setTimeout(() => void sendLate(), LATE_RETRY_MS);
    }
  }

  async function finish(handedIn: HandedIn) {
    stop();
    const isLate =
      handedIn.by !== "student" && Object.keys(unsent.answers).length > 0;
    if (isLate) {
      set({ phase: "done", handedIn, saving: "saving" });
      return sendLate();
    }
    // The answer to a hand-in can get lost, and then somebody writes on.
    const after = Object.entries(unsent.answers).filter(
      ([number]) => (unsent.times[number] ?? 0) > handedIn.at.getTime(),
    );
    unsent = {
      ...unsent,
      answers: Object.fromEntries(after),
      later: null,
      offlineSince: null,
    };
    // They are still there if a teacher lets the student back in.
    keep();
    set({ phase: "done", handedIn, saving: "saved", dropped: after.length });
  }

  async function send() {
    const changes: Changes = {
      ...(Object.keys(unsent.answers).length > 0 && {
        answers: { ...unsent.answers },
      }),
      ...(unsent.later && { later: unsent.later }),
      ...(events.length > 0 && { events: events.slice(0, MOST_EVENTS) }),
    };
    const handIn = wantsHandIn;
    if (changes.answers || changes.later || handIn) set({ saving: "saving" });
    let answer: Saved;
    try {
      answer = handIn
        ? await server.handIn({ changes, isTimeOver: handIn.isTimeOver })
        : await server.save({ changes });
    } catch {
      unsent = { ...unsent, offlineSince: unsent.offlineSince ?? now() };
      keep();
      set({ saving: "offline" });
      plan(RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]!);
      return;
    }
    failures = 0;
    const { offlineSince } = unsent;
    if (answer.state === "ELSEWHERE") {
      stop();
      keep();
      return set({ phase: "elsewhere" });
    }
    if (answer.state === "HANDED_IN") {
      // Its own hand-in carried everything, a closed test took nothing.
      const isOwn = handIn && isJustNow(answer.handedIn, handIn.isTimeOver);
      if (isOwn) arrived(changes);
      return finish(answer.handedIn);
    }
    if (offlineSince !== null) {
      const seconds = Math.round((now() - offlineSince) / 1000);
      unsent = { ...unsent, offlineSince: null };
      if (seconds >= 5) events.push({ kind: "offline", seconds });
    }
    arrived(changes);
    // There is more time than this page knew.
    if (handIn?.isTimeOver) wantsHandIn = null;
    offset = answer.now.getTime() - clock();
    const endsAt = answer.endsAt.getTime();
    const added = Math.round((endsAt - state.endsAt) / MINUTE);
    set({
      // More time can also come when it was over already.
      phase: "writing",
      endsAt,
      messages: answer.messages,
      added: added > 0 ? state.added + added : state.added,
      saving: hasUnsent() ? "saving" : "saved",
    });
    planEnd();
    plan(hasUnsent() || events.length > 0 ? PAUSE_MS : HEARTBEAT_MS);
  }

  const isJustNow = (handedIn: HandedIn, isTimeOver: boolean) =>
    handedIn.by === "student" ||
    (isTimeOver &&
      handedIn.by === "time" &&
      Math.abs(handedIn.at.getTime() - now()) < 5_000);

  function flush(): Promise<void> {
    clearTimeout(timer);
    if (isStopped) return Promise.resolve();
    running ??= send().finally(() => (running = null));
    return running;
  }

  onChange(state);
  planEnd();
  plan(hasUnsent() ? 0 : HEARTBEAT_MS);

  return {
    /** Of the server, in milliseconds. */
    now,
    state: () => state,
    /** `null` clears an answer. */
    answer(number: number, given: Given | null) {
      if (state.phase !== "writing" || now() >= state.endsAt) return;
      // Whoever goes on writing has changed their mind about handing in.
      wantsHandIn = null;
      unsent = {
        ...unsent,
        answers: { ...unsent.answers, [number]: given },
        times: { ...unsent.times, [number]: now() },
      };
      keep();
      set({
        answers: { ...state.answers, [number]: given },
        saving: unsent.offlineSince === null ? "saving" : "offline",
      });
      if (unsent.offlineSince === null) plan(PAUSE_MS);
    },
    markForLater(number: number, isMarked: boolean) {
      if (state.phase !== "writing") return;
      const later = state.later.filter((other) => other !== number);
      if (isMarked) later.push(number);
      unsent = { ...unsent, later };
      keep();
      set({ later });
      if (unsent.offlineSince === null) plan(PAUSE_MS);
    },
    /** Leaving the window is sent at once, the rest with the next save. */
    report(event: TestEvent) {
      if (state.phase !== "writing") return;
      events.push(event);
      if (unsent.offlineSince === null)
        plan(event.kind === "left" ? 0 : PAUSE_MS);
    },
    handIn() {
      if (state.phase !== "writing") return Promise.resolve();
      wantsHandIn ??= { isTimeOver: false };
      set({});
      const waiting = running;
      // A save on its way would answer without handing in.
      return waiting ? waiting.then(flush) : flush();
    },
    goOnWriting() {
      if (state.phase === "writing") wantsHandIn = null;
      set({});
    },
    /** The internet is back, or the page is seen again. */
    wake() {
      if (late === "waits") void sendLate();
      planEnd();
      if (state.phase === "writing" || state.phase === "over") plan(0);
    },
    /** Another page of Tutly was opened. The time goes on. */
    leave() {
      isClosed = true;
      if (state.phase === "writing") {
        events.push({ kind: "left" });
        void (running ? running.then(send) : send());
      }
      stop();
    },
    stop() {
      isClosed = true;
      stop();
    },
  };
}

export type TestSession = ReturnType<typeof createSession>;
