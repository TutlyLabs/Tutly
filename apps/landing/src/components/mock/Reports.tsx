import { Window } from "./Window";

const bars = [62, 58, 60, 55, 71, 44, 52, 66, 49, 57, 38, 46];

export function ReportsMock() {
  return (
    <Window
      title="Analytics · Statistics · React cohort"
      label="Course statistics: submissions per assignment, class-wise attendance and the share of evaluated submissions, filterable by mentor."
    >
      <div className="grid gap-3 p-4 @xl:grid-cols-3">
        <div className="bg-navy-raised/60 border-navy-line rounded-xl border p-3 @xl:col-span-2">
          <div className="flex items-center justify-between">
            <p className="text-[0.75rem] font-semibold">Attendance by class</p>
            <span className="border-navy-line text-navy-muted rounded-md border px-2 py-0.5 text-[0.625rem]">
              All mentors
            </span>
          </div>
          <svg
            viewBox="0 0 300 90"
            className="mt-2 w-full"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="att" x1="0" x2="0" y1="0" y2="1">
                <stop
                  offset="0"
                  stopColor="var(--app-blue)"
                  stopOpacity=".45"
                />
                <stop offset="1" stopColor="var(--app-blue)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 28C20 20 34 14 52 22s26 30 44 16 28-20 46-8 22 40 42 34 26-30 44-26 26 30 40 26 20-14 32-12V90H0Z"
              fill="url(#att)"
            />
            <path
              d="M0 28C20 20 34 14 52 22s26 30 44 16 28-20 46-8 22 40 42 34 26-30 44-26 26 30 40 26 20-14 32-12"
              fill="none"
              stroke="var(--app-blue)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div className="bg-navy-raised/60 border-navy-line grid place-items-center rounded-xl border p-3">
          <div className="relative">
            <svg viewBox="0 0 36 36" className="size-24 -rotate-90">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="var(--navy-line)"
                strokeWidth="5"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="var(--amber)"
                strokeWidth="5"
                strokeDasharray="88"
                strokeDashoffset="12"
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute inset-0 grid place-items-center font-mono text-sm font-semibold">
              86%
            </span>
          </div>
          <p className="text-navy-muted mt-1 text-[0.6875rem]">evaluated</p>
        </div>

        <div className="bg-navy-raised/60 border-navy-line rounded-xl border p-3 @xl:col-span-3">
          <p className="text-[0.75rem] font-semibold">
            Submissions per assignment
          </p>
          <div className="mt-3 flex h-20 items-end gap-1.5">
            {bars.map((h, i) => (
              <span
                key={i}
                className="bg-app-blue flex-1 rounded-t-sm"
                style={{ height: `${h}%`, opacity: i === 10 ? 0.45 : 1 }}
              />
            ))}
          </div>
        </div>
      </div>
    </Window>
  );
}
