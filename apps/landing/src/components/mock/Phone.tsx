import { Pill } from "./Window";

export function PhoneMock() {
  return (
    <div
      role="img"
      aria-label="The Tutly mobile app showing today's schedule, a class saved for offline viewing and a push notification that an assignment was reviewed."
      className="bg-navy text-navy-text border-navy-line mx-auto w-[17rem] rounded-[2.4rem] border-[6px] p-3 shadow-(--shadow-window)"
    >
      <div aria-hidden>
        <div className="bg-navy-line mx-auto h-1.5 w-16 rounded-full" />
        <div className="bg-navy-raised border-navy-line mt-4 flex items-start gap-2.5 rounded-2xl border p-3">
          <span className="bg-amber text-navy grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold">
            T
          </span>
          <div className="min-w-0">
            <p className="text-[0.75rem] font-semibold">Assignment reviewed</p>
            <p className="text-navy-muted text-[0.6875rem]">
              Counter component · 9 / 10 from your mentor
            </p>
          </div>
        </div>

        <p className="text-navy-muted mt-5 font-mono text-[0.625rem] tracking-widest uppercase">
          Today
        </p>
        <ul className="mt-2 space-y-2">
          <li className="bg-navy-raised border-navy-line rounded-2xl border p-3">
            <div className="flex items-center justify-between">
              <span className="text-[0.8125rem] font-semibold">
                Effects and data
              </span>
              <Pill tone="amber">Live 6 pm</Pill>
            </div>
            <p className="text-navy-muted text-[0.6875rem]">Class 13 · Zoom</p>
          </li>
          <li className="bg-navy-raised border-navy-line rounded-2xl border p-3">
            <div className="flex items-center justify-between">
              <span className="text-[0.8125rem] font-semibold">
                State and events
              </span>
              <Pill tone="pass">Downloaded</Pill>
            </div>
            <p className="text-navy-muted text-[0.6875rem]">
              Class 12 · watch offline
            </p>
            <div className="bg-navy-line mt-2.5 h-1 rounded-full">
              <div className="bg-app-blue h-full w-[38%] rounded-full" />
            </div>
          </li>
          <li className="bg-navy-raised border-navy-line rounded-2xl border p-3">
            <div className="flex items-center justify-between">
              <span className="text-[0.8125rem] font-semibold">Todo list</span>
              <Pill tone="fail">Due tomorrow</Pill>
            </div>
            <p className="text-navy-muted text-[0.6875rem]">
              Assignment 08 · 5 tests
            </p>
          </li>
        </ul>
        <div className="text-navy-muted mt-4 grid grid-cols-4 pb-1 text-center text-[0.625rem]">
          <span className="text-navy-text">Home</span>
          <span>Classes</span>
          <span>Chat</span>
          <span>Profile</span>
        </div>
      </div>
    </div>
  );
}
