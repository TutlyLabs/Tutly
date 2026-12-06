import { site } from "@/lib/site";

export const faqs = [
  {
    q: "How do students get an account?",
    a: "Instructors or admins enrol them. There is no public sign-up: a student signs in at learn.tutly.in, or at your organisation's own address, with the account their institution created.",
  },
  {
    q: "Can students get full marks just by passing the tests?",
    a: "Tests score correctness, and hidden tests make it harder to hard-code answers. They don't judge readability or approach. That is what the mentor review is for, and it carries its own score.",
  },
  {
    q: "Which languages and frameworks can assignments use?",
    a: "The browser playground has templates for HTML, CSS and JavaScript, React, Vue, Svelte, Angular and Solid, with TypeScript variants. Students can also submit a Git repository or an external link.",
  },
  {
    q: "How does attendance work?",
    a: "After a live class, upload the participant report from your meeting tool and set a minimum duration. Tutly matches participants to your roster and records attendance. It is not captured automatically in the background.",
  },
  {
    q: "Where does our data live, and can we leave?",
    a: "On Tutly Cloud we host it for you. If you self-host, everything stays on your own servers. The code is open under AGPL-3.0, so you are never locked in to us.",
  },
  {
    q: "What can an AI assistant do through MCP?",
    a: "An instructor creates an API key and connects an MCP client. The assistant can then list and create classes and assignments, write test suites and import attendance, with the same permissions as that instructor. Every write supports a dry run.",
  },
  {
    q: "Is there a mobile app?",
    a: "Yes, for Android and iOS, with push notifications and offline downloads of class videos.",
  },
  {
    q: "What does it cost?",
    a: "Self-hosting is free under AGPL-3.0. For Tutly Cloud, write to us with the size of your cohort and we will share pricing.",
  },
];

export function Faq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="bg-paper-deep border-rule border-y"
    >
      <div className="container grid gap-12 py-24 sm:py-32 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
        <div>
          <p className="eyebrow">Questions</p>
          <h2 id="faq-title" className="display mt-4 text-4xl sm:text-6xl">
            Straight answers.
          </h2>
          <p className="text-ink-soft mt-5 max-w-sm text-lg leading-relaxed">
            Something we missed? Write to{" "}
            <a
              href={`mailto:${site.salesEmail}`}
              className="link-underline text-ink"
            >
              {site.salesEmail}
            </a>
            .
          </p>
        </div>
        <div className="faq border-ink border-t-2">
          {faqs.map((f) => (
            <details
              key={f.q}
              name="faq"
              className="border-rule group border-b"
            >
              <summary className="flex cursor-pointer items-center justify-between gap-6 py-5 text-lg font-semibold sm:text-xl">
                {f.q}
                <span
                  aria-hidden
                  className="faq-mark border-rule group-hover:border-ink grid size-8 shrink-0 place-items-center rounded-full border text-xl leading-none font-normal transition-[rotate,border-color] duration-300"
                >
                  +
                </span>
              </summary>
              <p className="text-ink-soft max-w-2xl pb-6 text-[1.0625rem] leading-relaxed">
                {f.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
