import Link from "next/link";
import { ChevronLeft, Maximize } from "lucide-react";

import { onDay } from "@/components/certificate/Paper";
import { publicPath, runPath } from "@/lib/work-path";
import { Facts, Panel } from "@tutly/ui/panel";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import type { Page, Project, Work } from "./types";
import { MadeWith, WorkMarks, WorkTile } from "./marks";
import { ShareButton } from "./ShareButton";
import { TakeDown } from "./TakeDown";
import { firstName, inMonth } from "./types";
import {
  CodeLink,
  Feedback,
  isPictured,
  OpenWork,
  PlainRow,
  SmallWork,
} from "./WorkSection";
import { WorkStage } from "./WorkStage";

const FRAME =
  "bg-panel rounded-panel overflow-hidden shadow-[0_0_0_1px_var(--line)]";

/** The work itself, in the way its kind is looked at. */
function Stage({
  work,
  project,
  address,
}: {
  work: Work;
  project: Project | null;
  address: string;
}) {
  if (work.kind === "RUN" && project)
    return (
      <div className={FRAME}>
        <div className="text-muted-foreground text-small flex h-10 items-center gap-2 pr-1.5 pl-4 md:h-11.5 md:pl-4.5">
          <span className="min-w-0 flex-1 truncate">{work.title}</span>
          <Link
            href={runPath(address, work.id)}
            aria-label={`Open ${work.title} alone`}
            className="hover:bg-track grid size-9 place-items-center rounded-full"
          >
            <Maximize className="size-4.25" aria-hidden />
          </Link>
        </div>
        <div className="h-[min(70dvh,46rem)] min-h-80">
          <WorkStage
            project={project}
            title={work.title}
            picture={work.picture}
          />
        </div>
      </div>
    );
  if (work.kind === "TEXT")
    return (
      <article className="mt-5 max-w-160 text-[1.0625rem] leading-[1.65] whitespace-pre-line">
        {work.text}
      </article>
    );
  if (work.kind === "VIDEO" && work.link)
    return (
      <video
        controls
        playsInline
        preload="metadata"
        src={work.link}
        poster={work.picture ?? undefined}
        className="rounded-panel max-h-[75dvh] w-full bg-black"
      />
    );
  if (work.picture)
    return (
      <div className={FRAME}>
        <img
          src={work.picture}
          alt={work.title}
          className="mx-auto max-h-[80dvh] max-w-full object-contain"
        />
      </div>
    );
  return null;
}

/** One piece of work: it runs right here, and then its story. */
export function WorkView({
  page,
  work,
  project,
  address,
}: {
  page: Page;
  work: Work;
  project: Project | null;
  address: string;
}) {
  const others = page.work.filter(
    (each) => each.id !== work.id && !each.takenDown,
  );
  const pictured = others.filter(isPictured).slice(0, 3);
  const plain = pictured.length > 0 ? [] : others.slice(0, 3);
  const facts = [
    work.course && { name: "Course", value: work.course },
    work.madeAt && { name: "Made in", value: inMonth(work.madeAt) },
    work.reviewedAt && { name: "Reviewed", value: onDay(work.reviewedAt) },
  ].filter((fact) => typeof fact === "object" && fact !== null);
  const opensElsewhere = work.kind === "LINK" || work.kind === "PDF";
  const isText = work.kind === "TEXT";

  const title = (
    <>
      <h1 className="text-title md:text-[1.625rem]">{work.title}</h1>
      {work.sentence && (
        <p className="text-muted-foreground mt-1.5 max-w-160 text-base text-pretty">
          {work.sentence}
        </p>
      )}
      <WorkMarks work={work} />
    </>
  );

  return (
    <>
      <Link
        href={publicPath(address)}
        className="mb-4.5 inline-flex items-center gap-2 font-[550] underline-offset-4 hover:underline"
      >
        <ChevronLeft className="size-4.5" aria-hidden />
        <PersonAvatar
          accountId={page.id ?? page.handle}
          src={page.image}
          size={30}
        />
        {page.name}
      </Link>
      {work.takenDown && (
        <Panel className="mb-4.5">
          <p>
            <b className="font-semibold">
              {page.isSelf
                ? "Your college has taken this down."
                : "This is taken down."}
            </b>{" "}
            {page.isSelf
              ? "Others do not see it."
              : `Only staff and ${firstName(page.name)} see it.`}
          </p>
          <p className="text-muted-foreground mt-1 text-pretty">
            {onDay(work.takenDown.at)}: {work.takenDown.reason}
          </p>
        </Panel>
      )}
      {!isText && <Stage work={work} project={project} address={address} />}

      <div className="mt-9 grid gap-x-12 gap-y-7 md:grid-cols-[minmax(0,1fr)_21.5rem]">
        <div className="min-w-0">
          {title}
          {isText && <Stage work={work} project={null} address={address} />}
          {opensElsewhere && (
            <p className="mt-5">
              <OpenWork work={work} address={address} />
            </p>
          )}
          {work.learned && (
            <Section title="What I learned">
              <p className="max-w-160 text-base leading-[1.55] whitespace-pre-line">
                {work.learned}
              </p>
            </Section>
          )}
          {work.feedback && (
            <Section title="From the mentor">
              <Panel>
                <Feedback feedback={work.feedback} className="text-base" />
              </Panel>
            </Section>
          )}
        </div>
        <aside>
          {facts.length > 0 && (
            <Panel title="About this work">
              <Facts items={facts} />
            </Panel>
          )}
          {work.skills.length > 0 && (
            <Section title="Made with">
              <MadeWith skills={work.skills} size={42} isPlain />
            </Section>
          )}
          <p className="mt-5 flex flex-wrap gap-2 max-md:*:flex-1">
            <CodeLink work={work} />
            <ShareButton name={work.title} address={address} id={work.id} />
            {page.canTakeDown && (
              <TakeDown
                address={address}
                id={work.id}
                isTakenDown={work.takenDown !== null}
              />
            )}
          </p>
        </aside>
      </div>

      {others.length > 0 && (
        <Section title={`More from ${firstName(page.name)}`}>
          {pictured.length > 0 ? (
            <ul className="grid gap-x-5.5 gap-y-7 md:grid-cols-3">
              {pictured.map((each) => (
                <SmallWork key={each.id} work={each} address={address} />
              ))}
            </ul>
          ) : (
            <Rows>
              {plain.map((each) => (
                <PlainRow
                  key={each.id}
                  work={each}
                  address={address}
                  lead={<WorkTile work={each} />}
                />
              ))}
            </Rows>
          )}
        </Section>
      )}
    </>
  );
}
