import Link from "next/link";
import { CodeXml, Maximize, Play } from "lucide-react";

import { runPath, workPath } from "@/lib/work-path";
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
  TEXT: "Text",
} as const;

export const outside = {
  target: "_blank",
  rel: "noopener noreferrer nofollow",
};

/** Code runs alone on a page, a text is read, all else opens where it is. */
function OpenLink({
  work,
  address,
  ...props
}: { work: Work; address: string } & Omit<React.ComponentProps<"a">, "href">) {
  if (work.kind === "TEXT")
    return <Link href={workPath(address, work.id)} {...props} />;
  return work.kind === "RUN" ? (
    <Link href={runPath(address, work.id)} {...props} />
  ) : (
    <a href={work.link ?? undefined} {...outside} {...props} />
  );
}

const VERBS = {
  RUN: "Run it",
  VIDEO: "Watch",
  TEXT: "Read",
  LINK: "Open",
  PICTURE: "Open",
  PDF: "Open",
} as const;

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
  const verb = VERBS[work.kind];
  const isPlay = work.kind === "RUN" || work.kind === "VIDEO";
  return (
    <Button
      asChild
      variant={quiet ? "secondary" : "default"}
      className={className}
    >
      <OpenLink work={work} address={address}>
        {isPlay ? (
          <Play className="fill-current" />
        ) : (
          work.kind !== "TEXT" && <Maximize />
        )}
        {verb}
        <span className="sr-only">: {work.title}</span>
      </OpenLink>
    </Button>
  );
}

export function Feedback({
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
export function Shot({
  work,
  address,
  className,
}: {
  work: Work;
  address: string;
  className?: string;
}) {
  return (
    // The title leads to the same page, so a reader hears it once.
    <Link
      href={workPath(address, work.id)}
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
    </Link>
  );
}

/** Comes after the buttons where they would not be in sight otherwise. */
const LOW_SCREEN = "[@media(max-height:760px)]:md:order-1";

function LargeWork({
  work,
  address,
  isQuiet,
}: {
  work: Work;
  address: string;
  isQuiet?: boolean;
}) {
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
        <h3 className="text-title">
          <Link
            href={workPath(address, work.id)}
            className="underline-offset-4 hover:underline"
          >
            {work.title}
          </Link>
        </h3>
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
          <OpenWork work={work} address={address} quiet={isQuiet} />
          <CodeLink work={work} />
        </p>
      </div>
    </article>
  );
}

export function CodeLink({ work }: { work: Work }) {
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

/** The whole card leads to the page of the work. */
export function SmallWork({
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
    <li className={cn("group/work relative", className)}>
      <Shot work={work} address={address} className="rounded-item" />
      <h3 className="text-item mt-3">
        <Link
          href={workPath(address, work.id)}
          className="underline-offset-4 group-hover/work:underline after:absolute after:inset-0"
        >
          {work.title}
        </Link>
      </h3>
      <p className="text-muted-foreground text-[0.90625rem] leading-[1.45] text-pretty">
        {work.sentence || kind}
      </p>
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
  title: React.ReactNode;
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

export function PlainRow({
  work,
  address,
  lead,
  isFirst,
}: {
  work: Work;
  address: string;
  lead: React.ReactNode;
  /** The one filled button of the page. */
  isFirst?: boolean;
}) {
  return (
    <PlainWork
      lead={lead}
      title={
        <Link
          href={workPath(address, work.id)}
          className="underline-offset-4 hover:underline"
        >
          {work.title}
        </Link>
      }
      text={work.sentence}
      action={<OpenWork work={work} address={address} quiet={!isFirst} />}
    >
      <Feedback feedback={work.feedback} className="mt-3 max-w-160" />
      <WorkMarks work={work} />
    </PlainWork>
  );
}

const SMALL_ON_PHONE = 2;

export const isPictured = (work: Work) => Boolean(work.picture) || work.isPage;

export function WorkSection({
  page,
  action,
  isOwn,
}: {
  page: Page;
  action?: React.ReactNode;
  /** On the own page the filled button is "Share". */
  isOwn?: boolean;
}) {
  const address = page.handle ?? page.username ?? "";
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
    <Section title="Work" aside={action}>
      {large && <LargeWork work={large} address={address} isQuiet={isOwn} />}
      {small.length > SMALL_ON_PHONE ? (
        <Expandable total={pictured.length} className="md:hidden">
          {smallWorks}
        </Expandable>
      ) : (
        small.length > 0 && smallWorks
      )}
      <Rows className={cn(large && plain.length > 0 && "mt-4")}>
        {plain.map((work, index) => (
          <PlainRow
            key={work.id}
            work={work}
            address={address}
            lead={<WorkTile work={work} />}
            isFirst={!isOwn && !large && index === 0}
          />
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
