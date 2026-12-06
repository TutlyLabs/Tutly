const steps = [
  {
    day: "Mon",
    title: "Teach",
    body: "Run the class live on Zoom or Google Meet, or upload a recording. Students pick up where they left off.",
  },
  {
    day: "Tue",
    title: "Assign",
    body: "Attach an assignment to the class with starter code, a due date and a test suite, including hidden tests.",
  },
  {
    day: "Wed",
    title: "Auto-grade",
    body: "Students code in the browser and submit. Tests run in an isolated container and the score lands at once.",
  },
  {
    day: "Thu",
    title: "Review",
    body: "Mentors read the work tests can't judge, leave feedback, add their score or ask for changes.",
  },
  {
    day: "Fri",
    title: "See everyone",
    body: "Attendance, submissions and scores for every student and every mentor group, in one report.",
  },
];

export function Loop() {
  return (
    <section
      id="how"
      aria-labelledby="how-title"
      className="container py-24 sm:py-32"
    >
      <div className="max-w-2xl">
        <p className="eyebrow">How a week runs</p>
        <h2 id="how-title" className="display mt-4 text-4xl sm:text-6xl">
          Teach on Monday. Know where everyone stands by Friday.
        </h2>
      </div>

      <ol className="border-ink mt-14 grid border-t-2 md:grid-cols-5">
        {steps.map((s, n) => (
          <li
            key={s.title}
            className="reveal border-rule relative border-b py-7 md:border-r md:border-b-0 md:px-5 md:first:pl-0 md:last:border-r-0 md:last:pr-0"
          >
            <div className="flex items-baseline justify-between">
              <span className="eyebrow">{s.day}</span>
              <span className="text-rule font-display text-4xl leading-none">
                {n + 1}
              </span>
            </div>
            <h3 className="font-display mt-5 text-[1.7rem] leading-none font-medium">
              {s.title}
            </h3>
            <p className="text-ink-soft mt-3 text-[0.9375rem] leading-relaxed">
              {s.body}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
