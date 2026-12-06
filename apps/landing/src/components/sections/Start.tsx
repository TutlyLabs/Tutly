import { Arrow, Check, GitHubMark } from "@/components/site/Marks";
import { site } from "@/lib/site";

export function Start() {
  return (
    <section
      id="start"
      aria-labelledby="start-title"
      className="container py-24 sm:py-32"
    >
      <div className="max-w-2xl">
        <p className="eyebrow">Two ways to start</p>
        <h2 id="start-title" className="display mt-4 text-4xl sm:text-6xl">
          Hosted by us, or hosted by you.
        </h2>
        <p className="text-ink-soft mt-5 text-lg leading-relaxed">
          Accounts are created by your institution, so there is no public
          sign-up form. Tell us about your cohort and we will set you up.
        </p>
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        <article className="bg-ink text-paper relative flex flex-col rounded-[1.75rem] p-8 sm:p-10">
          <p className="font-mono text-xs tracking-[0.14em] uppercase opacity-70">
            Tutly Cloud
          </p>
          <h3 className="font-display mt-3 text-4xl font-medium">
            We run it for you
          </h3>
          <p className="mt-3 max-w-md leading-relaxed opacity-80">
            Your organisation on learn.tutly.in, your own subdomain or your
            college&apos;s domain. Write to us for pricing.
          </p>
          <ul className="mt-7 space-y-3">
            {[
              "Nothing to install or maintain",
              "Test runners, video and storage managed for you",
              "Android and iOS apps for your students",
            ].map((p) => (
              <li key={p} className="flex gap-3">
                <Check className="text-amber mt-1 shrink-0" />
                {p}
              </li>
            ))}
          </ul>
          <a
            href={site.contact}
            className="btn btn-amber mt-10 self-start px-6"
          >
            Talk to us about your cohort <Arrow />
          </a>
        </article>

        <article className="border-rule bg-card flex flex-col rounded-[1.75rem] border p-8 sm:p-10">
          <p className="eyebrow">Self-hosted</p>
          <h3 className="font-display mt-3 text-4xl font-medium">
            You run it yourself
          </h3>
          <p className="text-ink-soft mt-3 max-w-md leading-relaxed">
            The full platform, free under AGPL-3.0. Bring it up with Docker
            Compose on your own infrastructure.
          </p>
          <ul className="mt-7 space-y-3">
            {[
              "Every feature on this page, no licence key",
              "Your servers, your database, your students' data",
              "Issues and pull requests welcome",
            ].map((p) => (
              <li key={p} className="flex gap-3">
                <Check className="text-pen mt-1 shrink-0" />
                {p}
              </li>
            ))}
          </ul>
          <a
            href={site.github}
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost mt-10 self-start px-6"
          >
            <GitHubMark /> Get the code
          </a>
        </article>
      </div>
    </section>
  );
}
