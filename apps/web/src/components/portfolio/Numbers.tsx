import type { Page } from "./types";

/** At most three, and only strong ones: the server leaves out the others. */
export function Numbers({ page }: { page: Page }) {
  const { proof, certificates } = page;
  const numbers = [
    { value: proof?.reviewed, text: "assignments reviewed by mentors" },
    {
      value: certificates.length || null,
      text:
        certificates.length === 1
          ? "certificate anyone can check"
          : "certificates anyone can check",
    },
    {
      // The same number as below the calendar, never counted twice.
      value: proof?.year?.isStrong && proof.year.activeDays,
      text: "active days in a year",
    },
  ].filter(({ value }) => value);
  if (numbers.length === 0) return null;
  return (
    <dl className="mt-7.5 grid grid-cols-3 gap-5">
      {numbers.map(({ value, text }) => (
        <div key={text} className="flex flex-col-reverse justify-end">
          <dt className="text-muted-foreground text-small leading-[1.35] text-pretty">
            {text}
          </dt>
          <dd className="mb-1 text-[1.625rem] leading-[1.2] font-[650] tracking-[-0.035em]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
