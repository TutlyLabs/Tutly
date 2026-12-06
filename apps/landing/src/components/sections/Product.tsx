import type { ReactNode } from "react";
import { ClassroomMock } from "@/components/mock/Classroom";
import { ReportsMock } from "@/components/mock/Reports";
import { ReviewMock } from "@/components/mock/Review";
import { Check, Underlined } from "@/components/site/Marks";

function Feature({
  n,
  eyebrow,
  title,
  body,
  points,
  note,
  flip,
  children,
}: {
  n: string;
  eyebrow: string;
  title: ReactNode;
  body: string;
  points: string[];
  note?: string;
  flip?: boolean;
  children: ReactNode;
}) {
  return (
    <article className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-12">
      <div className={`lg:col-span-5 ${flip ? "lg:order-2" : ""}`}>
        <p className="eyebrow flex items-center gap-3">
          <span className="text-ink-soft">{n}</span>
          {eyebrow}
        </p>
        <h3 className="display mt-4 text-[2.1rem] sm:text-5xl">{title}</h3>
        <p className="text-ink-soft mt-5 text-lg leading-relaxed">{body}</p>
        <ul className="mt-6 space-y-3">
          {points.map((p) => (
            <li key={p} className="flex gap-3 leading-relaxed">
              <Check className="text-pen mt-1.5 shrink-0" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
        {note && (
          <p className="hand mt-6 -rotate-1 text-2xl" aria-hidden>
            {note}
          </p>
        )}
      </div>
      <div className={`reveal lg:col-span-7 ${flip ? "lg:order-1" : ""}`}>
        {children}
      </div>
    </article>
  );
}

function TestSuite() {
  const cases = [
    ["renders a button", "visible", "2"],
    ["starts at zero", "visible", "2"],
    ["increments on click", "visible", "3"],
    ["survives rapid clicks", "hidden", "3"],
  ];
  return (
    <div className="relative">
      <div
        role="img"
        aria-label="An assignment's test suite: three visible tests and one hidden test, each with its own points, with a React template selected."
        className="bg-card border-rule ruled rounded-2xl border p-5 shadow-(--shadow-card) sm:p-7"
      >
        <div aria-hidden>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Assignment 07</p>
              <p className="font-display mt-1 text-2xl font-medium">
                Counter component
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 font-mono text-xs">
              {[
                "React",
                "Vue",
                "Svelte",
                "Angular",
                "Solid",
                "Vanilla",
                "TypeScript",
              ].map((t, i) => (
                <span
                  key={t}
                  className={`rounded-full border px-2.5 py-1 ${i === 0 ? "bg-ink text-paper border-ink" : "border-rule text-ink-soft bg-card"}`}
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
          <table className="mt-6 w-full text-left text-[0.9375rem]">
            <thead className="text-ink-soft font-mono text-xs tracking-wider uppercase">
              <tr className="border-ink border-b">
                <th className="py-2 font-normal">Test case</th>
                <th className="py-2 font-normal">Shown to student</th>
                <th className="py-2 text-right font-normal">Points</th>
              </tr>
            </thead>
            <tbody>
              {cases.map(([name, vis, pts]) => (
                <tr key={name} className="border-rule border-b">
                  <td className="bg-card py-2.5 pr-3 font-medium">{name}</td>
                  <td className="bg-card text-ink-soft py-2.5">{vis}</td>
                  <td className="bg-card py-2.5 text-right font-mono">{pts}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-ink-soft mt-4 flex flex-wrap justify-between gap-2 text-sm">
            <span>Due Sunday, 11:59 pm · 1 submission allowed</span>
            <span className="text-ink font-mono font-semibold">10 points</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Product() {
  return (
    <section
      id="product"
      aria-labelledby="product-title"
      className="bg-paper-deep border-rule border-y"
    >
      <div className="container py-24 sm:py-32">
        <div className="max-w-3xl">
          <p className="eyebrow">The product</p>
          <h2 id="product-title" className="display mt-4 text-4xl sm:text-6xl">
            Built around the one thing that teaches code:{" "}
            <em className="font-normal">
              <Underlined>writing it.</Underlined>
            </em>
          </h2>
        </div>

        <div className="mt-20 space-y-28 sm:space-y-36">
          <Feature
            n="01"
            eyebrow="Playground and auto-grading"
            title="Assignments that check themselves."
            body="Students write and run code in the browser. When they submit, your tests run and the score is recorded. No zip files, no screenshots of output."
            points={[
              "Starter templates for React, Vue, Svelte, Angular, Solid and plain HTML, CSS and JavaScript, with TypeScript variants.",
              "Visible tests guide the student. Hidden tests keep the grading honest. Each case carries its own points.",
              "Tests run in locked-down containers with Jest, or in a real browser with Playwright.",
              "Prefer their own editor? Accept a Git repository or an external link instead.",
            ]}
            note="you write the tests once, not sixty times"
          >
            <TestSuite />
          </Feature>

          <Feature
            flip
            n="02"
            eyebrow="Mentor reviews"
            title="Tests score correctness. Mentors teach the rest."
            body="Passing tests is not the same as good code. Students are grouped under mentors who read each submission, leave feedback and add a score."
            points={[
              "A review queue per mentor: needs review, auto-scored, reviewed, changes requested.",
              "Students are notified the moment a review lands, and can ask doubts in the open.",
              "Instructors see how much of the cohort each mentor has evaluated.",
            ]}
          >
            <ReviewMock />
          </Feature>

          <Feature
            n="03"
            eyebrow="Classes and attendance"
            title="Live, recorded, and counted."
            body="Schedule live classes on Zoom or Google Meet and keep recordings next to the assignments they belong to. Then turn the meeting report into attendance."
            points={[
              "Recordings from YouTube, Drive, Zoom or your own uploads, with resume, notes and bookmarks.",
              "Upload the Zoom participant report, set a minimum duration, and attendance is matched to your roster.",
              "A calendar of classes, deadlines and holidays that students actually check.",
            ]}
          >
            <ClassroomMock />
          </Feature>

          <Feature
            flip
            n="04"
            eyebrow="Reports"
            title="Know who is actually writing code."
            body="Submissions, scores and attendance for the whole course, a mentor's group or a single student. The numbers a head of department asks for, without building a sheet."
            points={[
              "Course statistics, per-student reports and an activity log.",
              "Filter by mentor to see which groups are falling behind.",
              "Export attendance and reports when the office needs a file.",
            ]}
          >
            <ReportsMock />
          </Feature>
        </div>
      </div>
    </section>
  );
}
