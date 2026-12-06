import type { CSSProperties, ReactNode } from "react";
import { Check, PenArrow, PenCircle } from "@/components/site/Marks";

import { Pill, Window } from "./Window";

const K = ({ children }: { children: ReactNode }) => (
  <span className="text-[oklch(0.78_0.13_300)]">{children}</span>
);
const F = ({ children }: { children: ReactNode }) => (
  <span className="text-[oklch(0.82_0.11_230)]">{children}</span>
);
const S = ({ children }: { children: ReactNode }) => (
  <span className="text-[oklch(0.84_0.12_150)]">{children}</span>
);
const T = ({ children }: { children: ReactNode }) => (
  <span className="text-[oklch(0.8_0.13_45)]">{children}</span>
);

const lines: ReactNode[] = [
  <>
    <K>import</K> {"{ useState }"} <K>from</K> <S>&quot;react&quot;</S>;
  </>,
  "",
  <>
    <K>export default function</K> <F>Counter</F>() {"{"}
  </>,
  <>
    {"  "}
    <K>const</K> [count, setCount] = <F>useState</F>(0);
  </>,
  "",
  <>
    {"  "}
    <K>return</K> (
  </>,
  <>
    {"    <"}
    <T>button</T> onClick={"{() => "}
    <F>setCount</F>
    {"(count + 1)}>"}
  </>,
  <>{"      Clicked {count} times"}</>,
  <>
    {"    </"}
    <T>button</T>
    {">"}
  </>,
  "  );",
  "}",
];

const tests = [
  { name: "renders a button", pts: 2 },
  { name: "starts at zero", pts: 2 },
  { name: "increments on click", pts: 3 },
  { name: "survives rapid clicks", pts: 3, hidden: true },
];

export function AssignmentMock() {
  return (
    <div className="relative">
      <Window
        title="learn.tutly.in · Assignment 07 · Counter component"
        label="A Tutly assignment: a React counter component in the browser editor, with four automated tests passing and a mentor score of nine out of ten."
      >
        <div className="grid @xl:grid-cols-[1.35fr_1fr]">
          <div className="border-navy-line min-w-0 @xl:border-r">
            <div className="border-navy-line text-navy-muted flex gap-4 border-b px-4 py-2 font-mono text-[0.6875rem]">
              <span className="text-navy-text border-app-blue -mb-2 border-b-2 pb-2">
                Counter.jsx
              </span>
              <span>App.jsx</span>
              <span>styles.css</span>
            </div>
            <pre className="overflow-hidden px-4 py-4 font-mono text-[0.6875rem] leading-[1.7] @md:text-[0.75rem]">
              {lines.map((line, i) => (
                <div key={i} className="flex">
                  <span className="text-navy-line w-6 shrink-0 select-none">
                    {i + 1}
                  </span>
                  <span className="whitespace-pre">
                    {line}
                    {i === 6 && (
                      <i className="caret bg-app-blue ml-px inline-block h-3 w-[2px] translate-y-0.5" />
                    )}
                  </span>
                </div>
              ))}
            </pre>
          </div>

          <div className="bg-navy-raised/50 border-navy-line min-w-0 border-t p-4 @xl:border-t-0">
            <div className="flex items-center justify-between">
              <span className="text-[0.8125rem] font-semibold">Tests</span>
              <span className="after-tests">
                <Pill tone="pass">4 / 4 passed</Pill>
              </span>
            </div>
            <ul className="mt-3 space-y-2">
              {tests.map((t, i) => (
                <li
                  key={t.name}
                  className="bg-navy border-navy-line flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-[0.75rem]"
                >
                  <span
                    className="tick bg-pass text-navy grid size-4 shrink-0 place-items-center rounded-full"
                    style={{ "--i": i } as CSSProperties}
                  >
                    <Check width={10} height={10} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                  {t.hidden && <Pill>hidden</Pill>}
                  <span className="text-navy-muted font-mono text-[0.6875rem]">
                    {t.pts} pts
                  </span>
                </li>
              ))}
            </ul>

            <div className="after-tests border-navy-line mt-4 grid grid-cols-2 gap-3 border-t pt-4">
              <div>
                <p className="text-navy-muted text-[0.6875rem]">Tests</p>
                <p className="font-mono text-lg font-semibold">
                  10<span className="text-navy-muted text-xs"> / 10</span>
                </p>
              </div>
              <div className="relative">
                <p className="text-navy-muted text-[0.6875rem]">
                  Mentor review
                </p>
                <p className="font-mono text-lg font-semibold">
                  9<span className="text-navy-muted text-xs"> / 10</span>
                </p>
                <PenCircle
                  draw="load"
                  className="absolute -top-3 -left-4 h-[4.6rem] w-[8rem] [--pen:var(--amber)]"
                />
              </div>
            </div>
          </div>
        </div>
      </Window>

      <div
        aria-hidden
        className="after-tests absolute top-full right-4 mt-2 flex items-start gap-2 sm:right-16"
      >
        <p className="hand -rotate-2 text-right text-[1.45rem] sm:text-[1.6rem]">
          Clean! Next time try
          <br />
          setCount(c =&gt; c + 1)
        </p>
        <PenArrow
          draw="load"
          style={{ "--d": "3s" } as CSSProperties}
          className="-mt-3 h-11 w-14 shrink-0 -scale-x-100 rotate-[200deg]"
        />
      </div>
    </div>
  );
}
