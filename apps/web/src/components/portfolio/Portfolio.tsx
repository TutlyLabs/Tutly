import type { Page } from "./types";
import { CodingProfiles } from "./CodingProfiles";
import { About, Courses, Experience, Skills } from "./Details";
import { Head } from "./Head";
import { Checked } from "./marks";
import { Numbers } from "./Numbers";
import { WorkSection } from "./WorkSection";
import { Year } from "./Year";

/** A person's page as others see it. A part without content is not there. */
export function Portfolio({ page }: { page: Page }) {
  const isChecked =
    page.certificates.length > 0 ||
    page.work.some((work) => work.reviewedAt ?? work.testsPassed);
  return (
    <>
      <Head page={page} />
      <Numbers page={page} />
      <WorkSection page={page} />
      {/* On a phone the two columns become one list, in the order of `order`. */}
      <div className="flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_21.5rem] md:gap-12">
        <div className="contents md:block">
          <div className="order-1">
            <Skills page={page} />
          </div>
          <div className="order-4">
            <Year year={page.proof?.year ?? null} />
          </div>
          <div className="order-5">
            <Experience page={page} />
          </div>
        </div>
        <aside className="contents md:block">
          <div className="order-2">
            <Courses page={page} />
          </div>
          <div className="order-3">
            <CodingProfiles
              address={page.handle ?? page.username ?? page.id ?? ""}
              profile={
                page.profile && {
                  professionalProfiles: page.profile.professionalProfiles,
                }
              }
            />
          </div>
          <div className="order-6">
            <About page={page} />
          </div>
        </aside>
      </div>
      {isChecked && (
        <p className="border-line text-muted-foreground text-small mt-11 border-t pt-4.5 text-pretty">
          <Checked>Checked</Checked> means a mentor, a test or the college
          stands behind it. Everything else was added by {page.name}.
        </p>
      )}
    </>
  );
}
