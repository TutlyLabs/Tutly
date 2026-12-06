import { Pill, Window } from "./Window";

const queue = [
  {
    name: "Ananya R.",
    task: "Counter component",
    status: "Auto-scored",
    tone: "blue",
    active: true,
  },
  {
    name: "Karthik V.",
    task: "Counter component",
    status: "Needs review",
    tone: "amber",
  },
  {
    name: "Meera S.",
    task: "Todo list with filters",
    status: "Changes requested",
    tone: "fail",
  },
  {
    name: "Rohan D.",
    task: "Todo list with filters",
    status: "Reviewed",
    tone: "pass",
  },
  {
    name: "Sana K.",
    task: "Fetch and render users",
    status: "Needs review",
    tone: "amber",
  },
] as const;

export function ReviewMock() {
  return (
    <Window
      title="Assignments · Review queue"
      label="The mentor review queue: submissions marked auto-scored, needs review, changes requested or reviewed, with a feedback box and a score out of ten."
    >
      <div className="grid @xl:grid-cols-[1.1fr_1fr]">
        <ul className="border-navy-line divide-navy-line divide-y @xl:border-r">
          {queue.map((q) => (
            <li
              key={q.name}
              className={`flex items-center gap-3 px-4 py-3 ${"active" in q ? "bg-navy-raised" : ""}`}
            >
              <span className="bg-navy-line grid size-7 shrink-0 place-items-center rounded-full text-[0.6875rem] font-semibold">
                {q.name[0]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.8125rem] font-medium">
                  {q.name}
                </span>
                <span className="text-navy-muted block truncate text-[0.6875rem]">
                  {q.task}
                </span>
              </span>
              <Pill tone={q.tone}>{q.status}</Pill>
            </li>
          ))}
        </ul>
        <div className="border-navy-line border-t p-4 @xl:border-t-0">
          <p className="text-[0.8125rem] font-semibold">Ananya R.</p>
          <p className="text-navy-muted text-[0.6875rem]">
            Submitted 21:42 · 4 of 4 tests passed
          </p>
          <div className="bg-navy border-navy-line mt-3 rounded-lg border p-3 text-[0.75rem] leading-relaxed">
            Logic is right and the tests agree. Rename{" "}
            <code className="text-amber font-mono">cnt</code> to something a
            teammate can read, and use the updater form of setState.
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 whitespace-nowrap">
            <div className="flex items-center gap-2">
              <span className="text-navy-muted text-[0.6875rem]">Score</span>
              <span className="border-navy-line bg-navy rounded-md border px-2.5 py-1 font-mono text-[0.8125rem]">
                9 <span className="text-navy-muted">/ 10</span>
              </span>
            </div>
            <div className="flex gap-2">
              <span className="border-navy-line rounded-md border px-2.5 py-1 text-[0.6875rem]">
                Request changes
              </span>
              <span className="bg-app-blue rounded-md px-2.5 py-1 text-[0.6875rem] font-semibold text-white">
                Save review
              </span>
            </div>
          </div>
        </div>
      </div>
    </Window>
  );
}
