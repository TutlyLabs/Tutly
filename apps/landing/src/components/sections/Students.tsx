import { LeaderboardMock } from "@/components/mock/Leaderboard";

const perks = [
  {
    title: "A leaderboard worth climbing",
    body: "Points come from tests passed and mentor scores, so the top of the board is the people doing the work.",
  },
  {
    title: "Your coding profiles in one place",
    body: "Link LeetCode, CodeChef, Codeforces, HackerRank, InterviewBit and GitHub, and share a public profile page.",
  },
  {
    title: "Chat that stays with the course",
    body: "Course groups, mentor groups and direct messages, with replies, reactions and pinned posts.",
  },
  {
    title: "A certificate at the end",
    body: "Finish every assignment in a course and your certificate unlocks.",
  },
];

export function Students() {
  return (
    <section
      aria-labelledby="students-title"
      className="container py-24 sm:py-32"
    >
      <div className="bg-amber text-navy relative overflow-hidden rounded-[2rem] px-6 py-14 sm:px-12 sm:py-20 lg:px-16">
        <div className="relative grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="font-mono text-xs tracking-[0.14em] uppercase">
              For students
            </p>
            <h2
              id="students-title"
              className="display mt-4 text-4xl sm:text-6xl"
            >
              The work shows.{" "}
              <em className="font-normal">So does the progress.</em>
            </h2>
            <dl className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {perks.map((p) => (
                <div key={p.title} className="border-navy/25 border-t pt-4">
                  <dt className="font-semibold">{p.title}</dt>
                  <dd className="mt-1.5 text-[0.9375rem] leading-relaxed text-[oklch(0.3_0.06_266)]">
                    {p.body}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="reveal relative lg:rotate-2">
            <LeaderboardMock />
            <span
              aria-hidden
              className="text-navy font-display absolute -top-9 -right-3 grid size-24 rotate-12 place-items-center rounded-full bg-[oklch(0.97_0.013_88)] text-center text-[1.05rem] leading-[1.05] font-medium shadow-lg sm:-right-8 sm:size-28 sm:text-xl"
            >
              top of
              <br />
              the board
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
