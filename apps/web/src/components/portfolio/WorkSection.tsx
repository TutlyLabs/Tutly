import Link from "next/link";
import { CodeXml, Maximize, Play } from "lucide-react";

import { runPath } from "@/lib/work-path";
import { Button } from "@tutly/ui/button";
import { Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { cn } from "@tutly/utils";

import type { Page, Work } from "./types";
import { Expandable } from "./Expandable";
import { LiveShot } from "./LiveShot";
import { MadeWith, Tile, WorkMarks, WorkTile } from "./marks";
import { rowsOf, textOf, WAITS_ON_PHONE, webLink } from "./types";

const KIND_WORDS = {
  RUN: null,
  LINK: null,
  PICTURE: "Picture",
  PDF: "PDF",
  VIDEO: "Video",
} as const;

const outside = { target: "_blank", rel: "noopener noreferrer nofollow" };

/** Code runs on its own page, everything else opens where it is. */
function WorkLink({
  work,
  address,
  ...props
}: { work: Work; address: string } & Omit<React.ComponentProps<"a">, "href">) {
  return work.kind === "RUN" ? (
    <Link href={runPath(address, work.id)} {...props} />
  ) : (
    <a href={work.link ?? undefined} {...outside} {...props} />
  );
}

export function OpenWork({
  work,
  address,
  quiet,
  className,
}: {
  work: Work;
  address: string;
  quiet?: boolean;
  className?: string;
}) {
  const verb =
    work.kind === "RUN" ? "Run it" : work.kind === "VIDEO" ? "Watch" : "Open";
  const isPlay = work.kind === "RUN" || work.kind === "VIDEO";
  return (
    <Button
      asChild
      variant={quiet ? "secondary" : "default"}
      className={className}
    >
      <WorkLink work={work} address={address}>
        {isPlay ? <Play className="fill-current" /> : <Maximize />}
        {verb}
        <span className="sr-only">: {work.title}</span>
      </WorkLink>
    </Button>
  );
}

function Feedback({
  feedback,
  className,
}: {
  feedback: Work["feedback"];
  className?: string;
}) {
  if (!feedback) return null;
  return (
    <blockquote
      className={cn(
        "text-[0.9375rem] leading-[1.45] font-medium text-pretty",
        className,
      )}
    >
      “{feedback.text}”
      <cite className="text-muted-foreground text-small mt-0.5 block font-normal not-italic">
        {feedback.by}, mentor
      </cite>
    </blockquote>
  );
}

/** The picture of the work, or the work itself when it starts at once. */
function Shot({
  work,
  address,
  className,
}: {
  work: Work;
  address: string;
  className?: string;
}) {
  return (
    // The button below says the same, so a reader hears it once.
    <WorkLink
      work={work}
      address={address}
      tabIndex={-1}
      aria-hidden
      className={cn(
        "bg-track relative block aspect-16/10 overflow-hidden after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_#00000012] dark:after:shadow-[inset_0_0_0_1px_#ffffff1a]",
        className,
      )}
    >
      {work.picture ? (
        <img
          src={work.picture}
          alt=""
          className="size-full object-cover object-top-left"
          loading="lazy"
        />
      ) : (
        <LiveShot address={address} id={work.id} />
      )}
    </WorkLink>
  );
}

/** Comes after the buttons where they would not be in sight otherwise. */
const LOW_SCREEN = "[@media(max-height:760px)]:md:order-1";

function LargeWork({ work, address }: { work: Work; address: string }) {
  const kind = KIND_WORDS[work.kind];
  return (
    <article
      data-slot="panel"
      className="bg-panel rounded-panel grid overflow-hidden md:grid-cols-[minmax(0,1.72fr)_minmax(0,1fr)]"
    >
      {/* Lower on a low screen, so that "Run it" is in sight at once. */}
      <Shot
        work={work}
        address={address}
        className="md:aspect-16/9 [@media(max-height:760px)]:md:aspect-2/1"
      />
      <div className="flex flex-col justify-center p-4.5 pb-5 md:px-7 md:py-6.5">
        <h3 className="text-title">{work.title}</h3>
        {work.sentence && (
          <p className="text-muted-foreground mt-1.5 text-[0.96875rem] text-pretty">
            {work.sentence}
          </p>
        )}
        {kind && <p className="mt-3 text-[0.90625rem] font-[550]">{kind}</p>}
        <MadeWith skills={work.skills} className="mt-3.5" />
        <Feedback
          feedback={work.feedback}
          className={cn("border-track mt-4.5 border-t pt-4.5", LOW_SCREEN)}
        />
        <WorkMarks work={work} className={LOW_SCREEN} />
        <p className="mt-5 flex gap-2 max-md:*:flex-1">
          <OpenWork work={work} address={address} />
          <CodeLink work={work} />
        </p>
      </div>
    </article>
  );
}

function CodeLink({ work }: { work: Work }) {
  if (!work.codeLink) return null;
  return (
    <Button asChild variant="secondary">
      <a href={work.codeLink} {...outside}>
        <CodeXml />
        Code
      </a>
    </Button>
  );
}

function SmallWork({
  work,
  address,
  className,
}: {
  work: Work;
  address: string;
  className?: string;
}) {
  const kind = KIND_WORDS[work.kind];
  return (
    <li className={className}>
      <Shot work={work} address={address} className="rounded-item" />
      <div className="mt-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-item">{work.title}</h3>
          <p className="text-muted-foreground text-[0.90625rem] leading-[1.45] text-pretty">
            {work.sentence || kind}
          </p>
        </div>
        <OpenWork work={work} address={address} quiet />
      </div>
      <WorkMarks work={work} />
    </li>
  );
}

/** A piece of work without a picture. Never an empty frame. */
function PlainWork({
  lead,
  title,
  text,
  children,
  action,
}: {
  lead: React.ReactNode;
  title: string;
  text: string;
  children?: React.ReactNode;
  action: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-start gap-x-3.5 py-4.5 md:grid-cols-[2.75rem_minmax(0,1fr)_auto]">
      {lead}
      <div className="min-w-0">
        <h3 className="text-item">{title}</h3>
        {text && (
          <p className="text-muted-foreground mt-0.5 text-[0.9375rem] text-pretty">
            {text}
          </p>
        )}
        {children}
      </div>
      <div className="max-md:col-start-2 max-md:mt-3">{action}</div>
    </li>
  );
}

const SMALL_ON_PHONE = 2;

export function WorkSection({ page }: { page: Page }) {
  const address = page.handle ?? page.username ?? "";
  const isPictured = (work: Work) => Boolean(work.picture) || work.isPage;
  const pictured = page.work.filter(isPictured);
  const plain = page.work.filter((work) => !isPictured(work));
  const [large, ...small] = pictured;
  // Projects typed into the old form, until their owner chooses work.
  const typed = rowsOf(page.profile?.metadata && projectsOf(page)).filter(
    (project) => textOf(project, "title"),
  );
  if (page.work.length + typed.length === 0) return null;

  const smallWorks = (
    <ul className="mt-6 grid gap-x-5.5 gap-y-7 md:grid-cols-3">
      {small.map((work, index) => (
        <SmallWork
          key={work.id}
          work={work}
          address={address}
          className={cn(index >= SMALL_ON_PHONE && WAITS_ON_PHONE)}
        />
      ))}
    </ul>
  );

  return (
    <Section title="Work">
      {large && <LargeWork work={large} address={address} />}
      {small.length > SMALL_ON_PHONE ? (
        <Expandable total={pictured.length} className="md:hidden">
          {smallWorks}
        </Expandable>
      ) : (
        small.length > 0 && smallWorks
      )}
      <Rows className={cn(large && plain.length > 0 && "mt-4")}>
        {plain.map((work, index) => (
          <PlainWork
            key={work.id}
            lead={<WorkTile work={work} />}
            title={work.title}
            text={work.sentence}
            action={
              <OpenWork
                work={work}
                address={address}
                quiet={Boolean(large) || index > 0}
              />
            }
          >
            <Feedback feedback={work.feedback} className="mt-3 max-w-160" />
            <WorkMarks work={work} />
          </PlainWork>
        ))}
        {typed.map((project, index) => (
          <TypedProject key={index} project={project} />
        ))}
      </Rows>
    </Section>
  );
}

const projectsOf = ({ profile }: Page) =>
  (profile?.metadata as { projects?: unknown } | null)?.projects;

function TypedProject({ project }: { project: unknown }) {
  const link = webLink(textOf(project, "url"));
  return (
    <PlainWork
      lead={<Tile icon={CodeXml} size={44} />}
      title={textOf(project, "title")}
      text={textOf(project, "description")}
      action={
        link && (
          <Button asChild variant="secondary">
            <a href={link} {...outside}>
              <Maximize />
              Open
              <span className="sr-only">: {textOf(project, "title")}</span>
            </a>
          </Button>
        )
      }
    />
  );
}
