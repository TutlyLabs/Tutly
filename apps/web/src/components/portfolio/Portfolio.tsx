import type { Page } from "./types";
import { CodingProfiles } from "./CodingProfiles";
import { About, Badges, Courses, Experience, Skills } from "./Details";
import { Ending } from "./Ending";
import { Head } from "./Head";
import { Checked } from "./marks";
import { Numbers } from "./Numbers";
import { WorkSection } from "./WorkSection";
import { Year } from "./Year";

/** What the owner can press beside each part. Others get none of it. */
export interface OwnActions {
  head: React.ReactNode;
  work: React.ReactNode;
  skills: React.ReactNode;
  experience: React.ReactNode;
  coding: React.ReactNode;
  about: React.ReactNode;
}

/** A person's page as others see it. A part without content is not there. */
export function Portfolio({ page, own }: { page: Page; own?: OwnActions }) {
  const isChecked =
    page.certificates.length > 0 ||
    page.work.some((work) => work.reviewedAt ?? work.testsPassed);
  return (
    <>
      <Head page={page} actions={own?.head} />
      <Numbers page={page} />
      <WorkSection page={page} action={own?.work} isOwn={Boolean(own)} />
      {/* On a phone the two columns become one list, in the order of `order`. */}
      <div className="flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_21.5rem] md:gap-12">
        <div className="contents md:block">
          <div className="order-1">
            <Skills page={page} action={own?.skills} />
          </div>
          <div className="order-4">
            <Year year={page.proof?.year ?? null} />
          </div>
          <div className="order-5">
            <Experience page={page} action={own?.experience} />
          </div>
        </div>
        <aside className="contents md:block">
          <div className="order-2">
            <Courses page={page} />
          </div>
          <div id="coding" className="order-3 scroll-mt-4">
            <CodingProfiles
              action={own?.coding}
              address={page.handle ?? page.username ?? page.id ?? ""}
              profile={
                page.profile && {
                  professionalProfiles: page.profile.professionalProfiles,
                }
              }
            />
          </div>
          <div className="order-6">
            <Badges page={page} />
          </div>
          <div className="order-7">
            <About page={page} action={own?.about} />
          </div>
        </aside>
      </div>
      {!own && <Ending page={page} />}
      {isChecked && (
        <p className="border-line text-muted-foreground text-small mt-11 border-t pt-4.5 text-pretty">
          <Checked>Checked</Checked> means a mentor, a test or the college
          stands behind it. Everything else was added by {page.name}.
        </p>
      )}
    </>
  );
}
