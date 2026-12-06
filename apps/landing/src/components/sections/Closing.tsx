import { Arrow, PenTick } from "@/components/site/Marks";
import { site } from "@/lib/site";

export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="grain">
      <div className="container py-28 text-center sm:py-40">
        <PenTick className="mx-auto h-14 w-16" />
        <h2
          id="closing-title"
          className="display mx-auto mt-6 max-w-4xl text-[clamp(2.6rem,7.5vw,5.5rem)]"
        >
          Your next cohort deserves{" "}
          <em className="font-normal">better than a spreadsheet.</em>
        </h2>
        <p className="text-ink-soft mx-auto mt-6 max-w-xl text-lg leading-relaxed">
          Tell us how many students you teach and what you teach them. We will
          show you how it would run on Tutly.
        </p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a href={site.contact} className="btn btn-primary px-7">
            Talk to us about your cohort <Arrow />
          </a>
          <a href={site.signIn} className="btn btn-ghost px-6">
            Sign in to Tutly
          </a>
        </div>
      </div>
    </section>
  );
}
