import { Check } from "@/components/site/Marks";

import { Pill, Window } from "./Window";

export function ClassroomMock() {
  return (
    <div className="relative pb-40 sm:pb-32">
      <Window
        title="Classes · Week 4 · State and events"
        label="A recorded class playing in Tutly, with the class list for the week beside it."
      >
        <div className="grid @xl:grid-cols-[1.6fr_1fr]">
          <div className="p-4">
            <div className="relative grid aspect-video place-items-center overflow-hidden rounded-xl bg-[radial-gradient(120%_120%_at_20%_10%,oklch(0.36_0.09_262),oklch(0.17_0.04_266))]">
              <span className="grid size-12 place-items-center rounded-full bg-white/95">
                <svg
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  className="text-navy ml-0.5"
                  fill="currentColor"
                >
                  <path d="M4 2.5v11l9-5.5z" />
                </svg>
              </span>
              <span className="absolute top-3 left-3">
                <Pill>Recorded · 48 min</Pill>
              </span>
              <span className="absolute inset-x-3 bottom-3 h-1 rounded-full bg-white/20">
                <span className="bg-app-blue block h-full w-[38%] rounded-full" />
              </span>
            </div>
            <p className="mt-3 text-[0.8125rem] font-semibold">
              Class 12 · State and events in React
            </p>
            <p className="text-navy-muted text-[0.6875rem]">
              Resume from 18:14 · 2 assignments attached · Notes
            </p>
          </div>
          <ul className="border-navy-line divide-navy-line divide-y border-t text-[0.75rem] @xl:border-t-0 @xl:border-l">
            {[
              ["Class 11", "Props and composition", "Watched"],
              ["Class 12", "State and events", "Watching"],
              ["Class 13", "Effects and data", "Live · Thu 6 pm"],
              ["Class 14", "Forms", "Scheduled"],
            ].map(([n, t, s], i) => (
              <li
                key={n}
                className={`px-4 py-3 ${i === 1 ? "bg-navy-raised" : ""}`}
              >
                <span className="text-navy-muted block font-mono text-[0.625rem] uppercase">
                  {n}
                </span>
                <span className="block font-medium">{t}</span>
                <span className={i === 2 ? "text-amber" : "text-navy-muted"}>
                  {s}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Window>

      <div
        role="img"
        aria-label="Attendance import: a Zoom participant report matched against the roster, 58 matched, 2 ambiguous, 1 unmatched."
        className="bg-card border-rule reveal absolute right-0 bottom-0 w-[min(100%,19rem)] rounded-2xl border p-4 shadow-(--shadow-card) sm:-right-4 lg:-right-8"
      >
        <div aria-hidden>
          <p className="eyebrow">Attendance</p>
          <p className="mt-1.5 text-sm font-semibold">
            zoom-participants-class-12.xlsx
          </p>
          <p className="text-ink-soft text-xs">Minimum duration: 30 min</p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              ["58", "matched"],
              ["2", "ambiguous"],
              ["1", "unmatched"],
            ].map(([n, l]) => (
              <div key={l} className="bg-paper rounded-lg py-2">
                <dt className="font-display text-2xl font-medium">{n}</dt>
                <dd className="text-ink-soft text-[0.6875rem]">{l}</dd>
              </div>
            ))}
          </dl>
          <p className="text-ink-soft mt-3 flex items-center gap-1.5 text-xs">
            <Check className="text-pen" width={13} height={13} /> Export to XLSX
            when you need it
          </p>
        </div>
      </div>
    </div>
  );
}
