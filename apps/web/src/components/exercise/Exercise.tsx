"use client";

import { ChevronDown, Database, Play, RotateCcw, Type, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { lazy } from "@/lib/lazy";
import { api } from "@/trpc/react";
import { useIsMobile } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { LoadError } from "@tutly/ui/empty-state";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@tutly/ui/resizable";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";
import { isLanguage, LANGUAGES, type Language } from "@tutly/utils/code-run";

import { namedInput } from "./boxes";
import type { CodeEditorHandle } from "./CodeEditor";
import { ExerciseResult } from "./ExerciseResult";
import { ExerciseSkeleton } from "./ExerciseSkeleton";
import { ExerciseText } from "./ExerciseText";
import { marksOf, ownFile } from "./explain";
import { HandIns } from "./HandIns";
import type { SaveStatus } from "./saver";
import { type OpenedExercise, type Preview, useCodeRun } from "./use-code-run";
import { useHandIn, usePreviewHandIn } from "./use-hand-in";
import { useSavedCode, whereCodeIs, type SavedCode } from "./use-saved-code";
import { HOW_TO_BEGIN } from "./words";

const CodeEditor = lazy(
  () => import("./CodeEditor"),
  <div className="grid content-start gap-3 py-2 pl-14">
    {[40, 62, 0, 30, 48].map((width, index) => (
      <Skeleton
        key={index}
        className="h-3.5 rounded"
        style={{ width: `${width}%` }}
      />
    ))}
  </div>,
);

export type ExerciseEvent =
  | { kind: "paste"; length: number; isBlocked: boolean }
  | { kind: "run" }
  | { kind: "handedIn"; attempt: number }
  | { kind: "saved" | "notSaved" };

export interface ExerciseHandle {
  /** Resolves when everything typed is on the server, `false` if it is not. */
  flush: () => Promise<boolean>;
}

export interface ExerciseProps {
  id: string;
  ref?: React.Ref<ExerciseHandle>;
  /**
   * Inside a test. There is no hand-in then: what is saved when the test ends
   * counts, and nothing can be written after this.
   */
  endsAt?: Date;
  /** In a test: above the title, instead of the facts below it. */
  intro?: React.ReactNode;
  /** Only text from the clipboard; what was copied here stays allowed. */
  noPaste?: boolean;
  onEvent?: (event: ExerciseEvent) => void;
  onNext?: () => void;
}

/** Text, editor and result, without anything around them. */
export function Exercise(props: ExerciseProps) {
  const exercise = api.exercises.open.useQuery(
    { id: props.id },
    // What is being written must not be replaced by what was saved.
    { refetchOnWindowFocus: false },
  );
  const installed = api.exercises.languages.useQuery(undefined, {
    staleTime: 5 * 60_000,
  });
  // Later a failed look at the server changes nothing: people are writing here.
  if (!exercise.data && exercise.isError)
    return (
      <div className="px-4 py-6 md:px-10">
        <LoadError
          onRetry={() => void exercise.refetch()}
          className="mx-auto max-w-[46rem]"
        >
          The exercise could not be loaded. {whereCodeIs(props.id)}
        </LoadError>
      </div>
    );
  if (!exercise.data || installed.isLoading) return <ExerciseSkeleton />;

  const ready = new Set(installed.data?.map(({ language }) => language));
  const known = exercise.data.languages;
  const usable = known.filter((language) => ready.has(language));
  return (
    <Workbench
      key={props.id}
      {...props}
      exercise={exercise.data}
      // While the runner is away nobody should lose the language of their code.
      languages={usable.length > 0 ? usable : known}
    />
  );
}

const SIZES = { Small: 13, Normal: 14.5, Large: 16.5, "Very large": 19 };
type Size = keyof typeof SIZES;
const SIZE_KEY = "exercise:size";

function useLetterSize() {
  const [size, setSize] = useState<Size>(() => {
    try {
      const saved = localStorage.getItem(SIZE_KEY);
      return saved && saved in SIZES ? (saved as Size) : "Normal";
    } catch {
      return "Normal";
    }
  });
  return [
    size,
    (next: Size) => {
      setSize(next);
      try {
        localStorage.setItem(SIZE_KEY, next);
      } catch {
        // Then only until the page closes.
      }
    },
  ] as const;
}

const LOGOS: Partial<Record<Language, string>> = {
  c: "c",
  cpp: "cplusplus",
  java: "java",
  python: "python",
  javascript: "javascript",
  go: "go",
};

function LanguageLogo({ language }: { language: Language }) {
  const logo = LOGOS[language];
  return logo ? (
    <img
      src={`/figures/logos/${logo}.svg`}
      alt=""
      width={22}
      height={22}
      className="size-5.5"
    />
  ) : (
    <Database className="size-4.5" aria-hidden />
  );
}

const TOOL =
  "text-muted-foreground hover:bg-track hover:text-foreground grid size-8.5 cursor-pointer place-items-center rounded-full transition-colors duration-150";

function Tools({
  languages,
  code,
  size,
  onSize,
}: {
  languages: Language[];
  code: SavedCode;
  size: Size;
  onSize: (size: Size) => void;
}) {
  const { language, isStarter } = code;
  const name = (
    <>
      <LanguageLogo language={language} />
      {LANGUAGES[language].name}
    </>
  );
  const reset = () => {
    const before = code.code;
    code.reset();
    toast.done("Back to the beginning", { undo: () => code.write(before) });
  };
  return (
    <>
      {languages.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger className="hover:bg-track mr-1 -ml-1.5 flex h-8.5 cursor-pointer items-center gap-1.75 rounded-full px-2 font-medium transition-colors duration-150">
            {name}
            <ChevronDown className="text-muted-foreground size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-44">
            <DropdownMenuRadioGroup
              value={language}
              onValueChange={(next) => isLanguage(next) && code.choose(next)}
            >
              {languages.map((other) => (
                <DropdownMenuRadioItem key={other} value={other}>
                  <LanguageLogo language={other} />
                  {LANGUAGES[other].name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="mr-2 flex items-center gap-1.75 font-medium">
          {name}
        </span>
      )}
      <button
        type="button"
        className={cn(TOOL, isStarter && "pointer-events-none opacity-40")}
        disabled={isStarter}
        aria-label="Start again from the beginning"
        title="Start again from the beginning"
        onClick={reset}
      >
        <RotateCcw className="size-4.25" />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={TOOL}
          aria-label="Size of the letters"
          title="Size of the letters"
        >
          <Type className="size-4.25" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            value={size}
            onValueChange={(next) => onSize(next as Size)}
          >
            {Object.keys(SIZES).map((name) => (
              <DropdownMenuRadioItem key={name} value={name}>
                {name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

const SIGNS: Record<Language, string> = {
  python: ':()[]="_',
  sql: "(),='*;_",
  c: ';(){}[]&*<>"',
  cpp: ';(){}[]<>&:"',
  java: ';(){}[]<>="',
  javascript: ';(){}[]=>"`',
  go: '(){}[]:="&',
};

/** The signs that phones hide behind other keys. */
function SignRow({
  language,
  onSign,
}: {
  language: Language;
  onSign: (sign: string) => void;
}) {
  const tab = language === "go" ? "\t" : "    ";
  return (
    <div className="bg-track flex shrink-0 gap-1.5 overflow-x-auto px-2.5 py-2">
      {["Tab", ...SIGNS[language]].map((sign) => (
        <button
          key={sign}
          type="button"
          // Keeps the focus, and with it the keyboard, in the editor.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => onSign(sign === "Tab" ? tab : sign)}
          className="bg-background dark:bg-raised grid h-9.5 min-w-7.5 flex-1 place-items-center rounded-[0.5625rem] px-1.5 font-mono text-[0.9375rem] font-medium"
        >
          {sign}
        </button>
      ))}
    </div>
  );
}

function SaveProblem({ code }: { code: SavedCode }) {
  if (code.status !== "outdated") return null;
  return (
    <div
      role="alert"
      className="bg-track mx-2.5 mb-2 flex shrink-0 flex-wrap items-center gap-2 rounded-xl py-2 pr-2 pl-3.5"
    >
      <p className="min-w-40 flex-1 leading-snug">
        Another tab or device has newer code.
      </p>
      <Button size="sm" variant="ghost" onClick={code.keepMine}>
        Keep this one
      </Button>
      <Button size="sm" onClick={() => void code.takeNewer()}>
        Show the newer one
      </Button>
    </div>
  );
}

type PhoneTab = "text" | "code" | "result";
type TextTab = "exercise" | "hand-ins";

const isTyping = (event: KeyboardEvent) =>
  event.target instanceof Element &&
  event.target.closest(".cm-editor") !== null;

export function Workbench({
  exercise,
  languages,
  preview,
  ref,
  endsAt: givenEnd,
  intro,
  noPaste,
  onEvent,
  onNext,
}: Omit<ExerciseProps, "id"> & {
  exercise: OpenedExercise;
  languages: Language[];
  preview?: Preview;
}) {
  const isPhone = useIsMobile();
  const endsAt = givenEnd ?? exercise.endsAt;
  const isInTest = endsAt !== null;
  const editor = useRef<CodeEditorHandle>(null);
  const say = useRef(onEvent);
  useEffect(() => {
    say.current = onEvent;
  });

  const onStatus = useCallback((status: SaveStatus) => {
    if (status === "saved") say.current?.({ kind: "saved" });
    if (status === "failed" || status === "outdated")
      say.current?.({ kind: "notSaved" });
  }, []);
  const code = useSavedCode(exercise, languages, onStatus, !preview);
  const { settle } = code;
  useImperativeHandle(ref, () => ({ flush: () => settle() }), [settle]);
  const { run, execute, stop } = useCodeRun(exercise, preview);
  const handedIn = useHandIn(exercise.id);
  const triedOut = usePreviewHandIn(preview);
  const handIn = preview ? triedOut : handedIn;
  const [last, setLast] = useState<"run" | "handIn">("run");
  const [side, setSide] = useState<"tests" | "own">("tests");
  const [ownInput, setOwnInput] = useState(() =>
    namedInput(exercise.examples[0]?.input ?? "", exercise.signature?.params),
  );
  const [phoneTab, setPhoneTab] = useState<PhoneTab>("text");
  const [textTab, setTextTab] = useState<TextTab>("exercise");
  const [size, setSize] = useLetterSize();
  const [isOver, setIsOver] = useState(false);

  // The server decides; this only closes the button at the right moment.
  useEffect(() => {
    if (!endsAt) return;
    const check = () => setIsOver(Date.now() >= endsAt.getTime());
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, [endsAt]);

  const { language } = code;
  const isRunning = last === "run" && run.state === "waiting";
  const used = exercise.attempts.length;
  const hasHandIn = exercise.canHandIn && !isInTest;
  // After a test its final run can be looked at, once the teacher allows it.
  const hasList =
    !isInTest || (isOver && exercise.results === "all" && used > 0);
  const mayHandIn =
    hasHandIn &&
    !isOver &&
    !handIn.isBusy &&
    (exercise.maxAttempts === null || used < exercise.maxAttempts);

  const press = {
    run: () => {
      setLast("run");
      setPhoneTab("result");
      say.current?.({ kind: "run" });
      void execute(language, code.code, side === "own" ? ownInput : undefined);
    },
    handIn: () => {
      if (!mayHandIn) return;
      setLast("handIn");
      setPhoneTab("result");
      void code.flush();
      void handIn
        .handIn(language, code.code)
        .then(
          (made) =>
            made && say.current?.({ kind: "handedIn", attempt: made.number }),
        );
    },
  };
  const latest = useRef(press);
  useEffect(() => {
    latest.current = press;
  });
  // The editor has these keys itself.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
      if (isTyping(event)) return;
      event.preventDefault();
      if (event.shiftKey) latest.current.handIn();
      else latest.current.run();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const file = ownFile(exercise.kind, language);
  const shownRun = run.state === "done" ? run : null;
  const marks =
    last === "run"
      ? shownRun?.language === language
        ? marksOf(language, file, shownRun.result)
        : undefined
      : handIn.attempt?.compile
        ? marksOf(language, file, {
            status: "DID_NOT_COMPILE",
            compile: handIn.attempt.compile,
            results: [],
          })
        : undefined;
  const stableMarks = useStable(marks);

  const buttons = (
    <>
      <Button
        variant="secondary"
        onClick={isRunning ? stop : press.run}
        title={isRunning ? undefined : "Run the examples (Ctrl Enter)"}
        className="bg-track max-md:h-11.5 max-md:flex-1"
      >
        {isRunning ? <X /> : <Play className="fill-current" />}
        {isRunning ? "Stop" : "Run"}
      </Button>
      {hasHandIn && (
        <Button
          disabled={!mayHandIn}
          onClick={press.handIn}
          title="Run all tests (Ctrl Shift Enter)"
          className="max-md:h-11.5 max-md:flex-1"
        >
          Hand in
        </Button>
      )}
    </>
  );

  const text = (
    <section className="flex h-full min-h-0 flex-col md:pl-3.5">
      {hasList && (!isPhone || used > 0) && (
        <TabRow
          quiet
          label="Exercise and hand-ins"
          value={textTab}
          onChange={setTextTab}
          tabs={[
            { name: "exercise", label: "Exercise" },
            { name: "hand-ins", label: "Hand-ins", count: used || undefined },
          ]}
          className="mt-1.25 mb-3.5 shrink-0 max-md:px-4 md:-ml-3.5"
        />
      )}
      <div className="min-h-0 flex-1 overflow-y-auto pb-6 max-md:px-4 md:pr-7">
        {textTab === "exercise" || !hasList ? (
          <ExerciseText
            exercise={exercise}
            language={language}
            intro={isInTest ? (intro ?? null) : undefined}
          />
        ) : (
          <HandIns
            exercise={exercise}
            onOpen={(attemptId) => {
              handIn.show(attemptId);
              setLast("handIn");
              setPhoneTab("result");
            }}
          />
        )}
      </div>
    </section>
  );

  const writing = (
    <section
      aria-label="Your code"
      className="bg-panel md:rounded-panel flex h-full min-h-0 flex-col overflow-hidden"
    >
      <header className="flex shrink-0 items-center gap-1 py-2 pr-2.5 pl-3.5 md:pt-2.5">
        <Tools languages={languages} code={code} size={size} onSize={setSize} />
        {!isPhone && <div className="ml-auto flex gap-2">{buttons}</div>}
      </header>
      <SaveProblem code={code} />
      <div className="min-h-0 flex-1">
        <CodeEditor
          ref={editor}
          language={language}
          value={code.code}
          onChange={code.write}
          label={`Your code in ${LANGUAGES[language].name}`}
          marks={stableMarks}
          hint={
            exercise.kind === "FUNCTION" ? undefined : HOW_TO_BEGIN[language]
          }
          size={SIZES[size] - (isPhone ? 1 : 0)}
          readOnly={isOver}
          noPaste={noPaste}
          onPaste={(paste) => onEvent?.({ kind: "paste", ...paste })}
          onRun={press.run}
          onHandIn={hasHandIn ? press.handIn : undefined}
        />
      </div>
      {isPhone && (
        <SignRow
          language={language}
          onSign={(sign) => editor.current?.insert(sign)}
        />
      )}
    </section>
  );

  const result = (
    <section
      aria-label="Result"
      className="md:bg-panel md:rounded-panel h-full overflow-y-auto px-4 pt-1.5 pb-4.5 md:pt-3 md:pr-4.5 md:pl-5"
    >
      <ExerciseResult
        exercise={exercise}
        isInTest={isInTest}
        run={run}
        handIn={handIn}
        isHandIn={last === "handIn"}
        side={side}
        onSide={setSide}
        ownInput={ownInput}
        onOwnInput={setOwnInput}
        onAgain={press.run}
        onNext={onNext}
      />
    </section>
  );

  if (isPhone)
    return (
      <div className="flex h-full min-h-0 flex-col">
        <PhoneTabs value={phoneTab} onChange={setPhoneTab} />
        {/* All three stay, so the editor keeps its place and its history. */}
        <div className="min-h-0 flex-1">
          <div className={cn("h-full", phoneTab !== "text" && "hidden")}>
            {text}
          </div>
          <div className={cn("h-full", phoneTab !== "code" && "hidden")}>
            {writing}
          </div>
          <div className={cn("h-full", phoneTab !== "result" && "hidden")}>
            {result}
          </div>
        </div>
        <footer className="border-line flex shrink-0 gap-2 border-t px-4 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
          {buttons}
        </footer>
      </div>
    );

  return (
    <ResizablePanelGroup
      direction="horizontal"
      autoSaveId="exercise"
      className="pr-4 pb-4 pl-2.5"
    >
      <ResizablePanel defaultSize={33} minSize={20} order={1} id="text">
        {text}
      </ResizablePanel>
      <ResizableHandle className={GAP} />
      <ResizablePanel defaultSize={67} minSize={35} order={2} id="work">
        <ResizablePanelGroup direction="vertical" autoSaveId="exercise-work">
          <ResizablePanel defaultSize={67} minSize={20} order={1} id="code">
            {writing}
          </ResizablePanel>
          <ResizableHandle className={GAP} />
          <ResizablePanel defaultSize={33} minSize={12} order={2} id="result">
            {result}
          </ResizablePanel>
        </ResizablePanelGroup>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

/** Only the space between two parts, with a line while it is moved. */
const GAP =
  "w-2.5 bg-transparent after:w-0.75 after:rounded-full after:transition-colors after:duration-150 hover:after:bg-track data-[resize-handle-state=drag]:after:bg-input data-[panel-group-direction=vertical]:h-2.5 data-[panel-group-direction=vertical]:after:h-0.75";

function PhoneTabs({
  value,
  onChange,
}: {
  value: PhoneTab;
  onChange: (tab: PhoneTab) => void;
}) {
  const tabs: [PhoneTab, string][] = [
    ["text", "Exercise"],
    ["code", "Code"],
    ["result", "Result"],
  ];
  return (
    <div className="shrink-0 px-4 pb-2.5">
      <div
        role="tablist"
        aria-label="Parts of the exercise"
        className="bg-soft flex rounded-full p-0.75"
      >
        {tabs.map(([name, label]) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={name === value}
            onClick={() => onChange(name)}
            className={cn(
              "text-muted-foreground text-small h-9 flex-1 cursor-pointer rounded-full font-medium",
              name === value &&
                "bg-raised text-foreground dark:bg-track shadow-[0_1px_2px_#00000014]",
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The same object as long as it says the same. */
function useStable<T>(value: T): T {
  const text = JSON.stringify(value);
  const [kept, setKept] = useState({ text, value });
  if (kept.text !== text) {
    setKept({ text, value });
    return value;
  }
  return kept.value;
}
