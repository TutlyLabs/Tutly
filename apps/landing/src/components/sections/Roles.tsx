import { Check } from "@/components/site/Marks";

const roles = [
  {
    id: "instructor",
    label: "Instructors",
    lead: "Set the course up once, then spend your time teaching.",
    points: [
      "Create courses, classes and assignments with full test suites.",
      "Enrol students and assign each one to a mentor.",
      "Import attendance from meeting reports and mark holidays.",
      "See statistics and reports for the whole course.",
      "Create API keys and let an AI assistant do the setup through MCP.",
    ],
  },
  {
    id: "mentor",
    label: "Mentors",
    lead: "A clear queue of your own students' work, and nothing else.",
    points: [
      "Review submissions, score them and request changes.",
      "Answer doubts and message your group directly.",
      "Track attendance and progress for the students assigned to you.",
      "Export a report for your group as a CSV.",
    ],
  },
  {
    id: "student",
    label: "Students",
    lead: "Everything for the course behind one sign-in.",
    points: [
      "Watch live and recorded classes and resume where you stopped.",
      "Write, run and submit code in the browser and get test results at once.",
      "Read mentor feedback, ask doubts, keep notes and bookmarks.",
      "Follow your scores, attendance and rank on the leaderboard.",
      "Use the mobile app, with class videos saved for offline viewing.",
    ],
  },
  {
    id: "institution",
    label: "Institutions",
    lead: "Visibility for the department, without a new spreadsheet.",
    points: [
      "One organisation for all your courses, on your own subdomain or domain.",
      "Roles and permissions for admins, instructors, mentors and students.",
      "Attendance and performance reports you can export.",
      "Open source under AGPL-3.0. Host it yourself, or let us host it.",
    ],
  },
];

export function Roles() {
  return (
    <section
      id="roles"
      aria-labelledby="roles-title"
      className="container pb-24 sm:pb-32"
    >
      <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <div>
          <p className="eyebrow">Who it&apos;s for</p>
          <h2 id="roles-title" className="display mt-4 text-4xl sm:text-6xl">
            Four roles, one source of truth.
          </h2>
          <p className="text-ink-soft mt-5 max-w-md text-lg leading-relaxed">
            Each person sees what they need for their part of the cohort, and
            the data underneath is the same.
          </p>
        </div>

        <div className="roles">
          <fieldset>
            <legend className="sr-only">Choose a role</legend>
            <div className="border-rule bg-card inline-flex max-w-full flex-wrap gap-1 rounded-3xl border p-1.5 sm:rounded-full">
              {roles.map((r, i) => (
                <span key={r.id} className="contents">
                  <input
                    type="radio"
                    name="role"
                    id={`role-${r.id}`}
                    defaultChecked={i === 0}
                    className="sr-only"
                  />
                  <label
                    htmlFor={`role-${r.id}`}
                    className="text-ink-soft cursor-pointer rounded-full px-4 py-2 text-[0.9375rem] font-semibold transition-colors"
                  >
                    {r.label}
                  </label>
                </span>
              ))}
            </div>
          </fieldset>

          {roles.map((r) => (
            <div
              key={r.id}
              data-role={r.id}
              className="border-ink mt-8 hidden gap-6 border-t-2 pt-7"
            >
              <p className="font-display text-[1.7rem] leading-tight sm:text-3xl">
                {r.lead}
              </p>
              <ul className="grid gap-x-10 gap-y-3.5 sm:grid-cols-2">
                {r.points.map((p) => (
                  <li key={p} className="flex gap-3 leading-relaxed">
                    <Check className="text-pen mt-1.5 shrink-0" />
                    <span className="text-ink-soft">{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
