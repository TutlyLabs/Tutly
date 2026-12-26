import type { LucideIcon } from "lucide-react";
import {
  AlignLeft,
  CircleCheck,
  CodeXml,
  FileText,
  Image,
  Link2,
  Play,
  Sparkles,
} from "lucide-react";

import { cn } from "@tutly/utils";

import type { Work } from "./types";

/** A mentor, a test or the college stands behind this. Never on a person. */
export function Checked({ children }: { children: string }) {
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.25 align-[-0.2em] text-[0.84375rem] font-[550] whitespace-nowrap">
      <CircleCheck className="size-3.75" aria-hidden />
      {children}
    </span>
  );
}

export function WorkMarks({
  work,
  className,
}: {
  work: Work;
  className?: string;
}) {
  if (!work.reviewedAt && !work.testsPassed && !work.isTakenDown) return null;
  return (
    <p className={cn("mt-2 flex flex-wrap gap-x-3.5 gap-y-1", className)}>
      {work.reviewedAt && <Checked>Reviewed by a mentor</Checked>}
      {work.testsPassed && <Checked>All tests passed</Checked>}
      {work.isTakenDown && (
        <span className="text-danger text-[0.84375rem] font-[550]">
          Taken down
        </span>
      )}
    </p>
  );
}

const LOGOS: Record<string, string> = {
  html: "html5",
  html5: "html5",
  css: "css3",
  css3: "css3",
  javascript: "javascript",
  js: "javascript",
  typescript: "typescript",
  ts: "typescript",
  react: "react",
  "react.js": "react",
  reactjs: "react",
  "next.js": "nextjs",
  nextjs: "nextjs",
  "node.js": "nodejs",
  nodejs: "nodejs",
  node: "nodejs",
  mongodb: "mongodb",
  mysql: "mysql",
  postgresql: "postgresql",
  python: "python",
  java: "java",
  "spring boot": "spring",
  spring: "spring",
  c: "c",
  "c++": "cplusplus",
  git: "git",
  "tailwind css": "tailwindcss",
  tailwind: "tailwindcss",
  bootstrap: "bootstrap",
};

const logoOf = (skill: string) => LOGOS[skill.trim().toLowerCase()];
const isCode = (skill: string) =>
  /^(redux|react router|vue|svelte|angular|sql|express)$/i.test(skill.trim());

/** The square in front of a row: a logo or an icon. */
export function Tile({
  logo,
  icon: Icon,
  size = 42,
  className,
}: {
  logo?: string;
  icon?: LucideIcon | React.ComponentType<{ size?: number }>;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bg-logo-tile inline-grid shrink-0 place-items-center rounded-[27%] text-[#17181c]",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden
    >
      {logo ? (
        <img
          src={`/figures/logos/${logo}.svg`}
          alt=""
          width={Math.round(size * 0.62)}
          height={Math.round(size * 0.62)}
        />
      ) : (
        Icon && <Icon size={Math.round(size * 0.48)} />
      )}
    </span>
  );
}

export function SkillTile({ skill, size }: { skill: string; size?: number }) {
  return (
    <Tile
      logo={logoOf(skill)}
      icon={isCode(skill) ? CodeXml : Sparkles}
      size={size}
    />
  );
}

const KIND_ICONS = {
  RUN: CodeXml,
  LINK: Link2,
  PICTURE: Image,
  PDF: FileText,
  VIDEO: Play,
  TEXT: AlignLeft,
} as const;

/** What the work is made with, or what kind of thing it is. */
export function WorkTile({ work, size = 44 }: { work: Work; size?: number }) {
  const logo = work.skills.map(logoOf).find(Boolean);
  return <Tile logo={logo} icon={KIND_ICONS[work.kind]} size={size} />;
}

/** The logos below a large piece of work, each with its name for a reader. */
export function MadeWith({
  skills,
  size = 28,
  isPlain,
  className,
}: {
  skills: string[];
  size?: number;
  /** Straight on the page instead of on a grey panel. */
  isPlain?: boolean;
  className?: string;
}) {
  const known = skills.filter(logoOf);
  if (known.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {known.map((skill) => (
        <li key={skill} title={skill}>
          <Tile
            logo={logoOf(skill)}
            size={size}
            className={cn(!isPlain && "look:bg-raised")}
          />
          <span className="sr-only">{skill}</span>
        </li>
      ))}
    </ul>
  );
}
