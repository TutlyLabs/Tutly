import type { CSSProperties } from "react";
import { AssignmentMock } from "@/components/mock/Assignment";
import { Arrow, GitHubMark, PenUnderline } from "@/components/site/Marks";
import { site } from "@/lib/site";

const i = (n: number) => ({ "--i": n }) as CSSProperties;

export function Hero() {
  return (
    <section className="grain overflow-x-clip">
      <div className="container grid items-center gap-x-10 gap-y-14 pt-14 pb-32 sm:pt-20 lg:grid-cols-[1fr_1.08fr] lg:pt-24 lg:pb-36">
        <div className="min-w-0">
          <p className="enter eyebrow flex items-center gap-2" style={i(0)}>
            <span className="bg-amber inline-block size-1.5 rounded-full" />
            Open-source LMS for coding cohorts
          </p>
          <h1
            className="enter display mt-5 text-[clamp(2.75rem,8.6vw,5.4rem)]"
            style={i(1)}
          >
            Run your whole coding cohort{" "}
            <em className="relative inline-block font-normal whitespace-nowrap">
              in one place.
              <PenUnderline
                draw="load"
                style={{ "--d": "1.1s" } as CSSProperties}
                className="absolute -bottom-[0.08em] left-0 h-[0.2em] w-full [--pen:var(--amber)]"
              />
            </em>
          </h1>
          <p
            className="enter text-ink-soft mt-7 max-w-[34rem] text-lg leading-relaxed sm:text-xl"
            style={i(2)}
          >
            Classes, a browser playground, assignments that grade themselves
            against your tests, mentor reviews and attendance. Built for
            colleges and trainers who are done juggling Zoom links, spreadsheets
            and WhatsApp groups.
          </p>
          <div
            className="enter mt-9 flex flex-col gap-3 sm:flex-row sm:items-center"
            style={i(3)}
          >
            <a href={site.contact} className="btn btn-primary px-6">
              Talk to us about your cohort <Arrow />
            </a>
            <a
              href={site.github}
              target="_blank"
              rel="noreferrer"
              className="btn btn-ghost px-5"
            >
              <GitHubMark /> View on GitHub
            </a>
          </div>
          <p className="enter text-ink-soft mt-6 text-[0.9375rem]" style={i(4)}>
            Already enrolled by your college?{" "}
            <a
              href={site.signIn}
              className="link-underline text-ink font-semibold"
            >
              Sign in
            </a>
          </p>
        </div>

        <div className="enter min-w-0 lg:-mr-10 xl:-mr-20" style={i(3)}>
          <AssignmentMock />
        </div>
      </div>
    </section>
  );
}
