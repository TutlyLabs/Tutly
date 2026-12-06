import { PenStrike } from "@/components/site/Marks";

const old = [
  "Recording links in a Drive folder",
  "Attendance in a spreadsheet",
  "Assignments over WhatsApp",
  "Sixty zip files to open and grade",
  "Marks in yet another sheet",
];

export function Stack() {
  return (
    <section aria-labelledby="stack-title" className="border-rule border-y">
      <div className="container grid gap-8 py-12 lg:grid-cols-[18rem_1fr] lg:items-center">
        <h2 id="stack-title" className="font-display text-2xl leading-tight">
          One tab instead of
          <br className="hidden lg:block" /> the usual five.
        </h2>
        <ul className="flex flex-wrap gap-x-3 gap-y-3">
          {old.map((item) => (
            <li
              key={item}
              className="border-rule bg-card text-ink-soft relative rounded-full border px-4 py-2 text-[0.9375rem]"
            >
              <span className="sr-only">Replaces: </span>
              {item}
              <PenStrike className="absolute inset-x-2 top-1/2 h-3 w-[calc(100%-1rem)] -translate-y-1/2" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
