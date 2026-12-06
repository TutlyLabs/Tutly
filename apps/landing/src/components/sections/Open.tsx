import { TerminalMock } from "@/components/mock/Terminal";
import { Arrow, GitHubMark } from "@/components/site/Marks";
import { site } from "@/lib/site";

const tools = [
  "tutly_upsert_class",
  "tutly_upsert_assignment",
  "tutly_import_attendance",
  "tutly_attendance_summary",
  "tutly_list_assignments",
];

export function Open() {
  return (
    <section
      id="open"
      aria-labelledby="open-title"
      className="bg-navy text-navy-text relative overflow-hidden"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 [background-image:linear-gradient(var(--navy-line)_1px,transparent_1px),linear-gradient(90deg,var(--navy-line)_1px,transparent_1px)] [mask-image:radial-gradient(80%_70%_at_70%_30%,black,transparent)] [background-size:3rem_3rem] opacity-40"
      />
      <div className="relative container grid gap-16 py-24 sm:py-32 lg:grid-cols-2 lg:gap-20">
        <div>
          <p className="eyebrow [--pen:var(--amber)]">Open source · AGPL-3.0</p>
          <h2 id="open-title" className="display mt-4 text-4xl sm:text-6xl">
            Read the code. Run it yourself.{" "}
            <em className="text-amber font-normal">
              Hand the busywork to an AI.
            </em>
          </h2>
          <p className="text-navy-muted mt-6 max-w-xl text-lg leading-relaxed">
            Tutly is developed in the open. Audit how grading works, host it on
            your own servers with Docker, and keep your students&apos; data
            where your institution wants it.
          </p>
          <p className="text-navy-muted mt-4 max-w-xl text-lg leading-relaxed">
            It also ships an MCP server, so assistants like Claude or Cursor can
            create classes, write assignments with their test suites and import
            attendance. They act with the instructor&apos;s permissions and
            nothing more, and every write can be previewed as a dry run first.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <a
              href={site.github}
              target="_blank"
              rel="noreferrer"
              className="btn btn-amber px-6"
            >
              <GitHubMark /> Star Tutly on GitHub
            </a>
            <a
              href={site.docs}
              target="_blank"
              rel="noreferrer"
              className="btn border-navy-line hover:border-navy-text border px-5"
            >
              Read the docs <Arrow />
            </a>
          </div>
        </div>

        <div className="reveal min-w-0">
          <TerminalMock />
          <ul className="mt-5 flex flex-wrap gap-2 font-mono text-xs">
            {tools.map((t) => (
              <li
                key={t}
                className="border-navy-line text-navy-muted rounded-full border px-3 py-1.5"
              >
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
