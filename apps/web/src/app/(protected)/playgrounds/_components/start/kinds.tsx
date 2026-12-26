import type { IconType } from "react-icons";
import { RiSvelteFill } from "react-icons/ri";
import { SiAngular, SiSolid, SiVuedotjs } from "react-icons/si";

import type { DraftPlace } from "@/lib/drafts/place";

/** Opens without anything being put together first. */
export const PAGE = "html-css-js";

interface Kind {
  template: string;
  name: string;
  /** For whoever does not know what the name means. */
  about?: string;
  /** Courses that need it. */
  courses?: RegExp;
  /** In /figures/logos, or a mark in one colour. */
  logo: string | { icon: IconType; colour: string };
}

const PACKAGES = "For libraries from npm";
const VUE = { icon: SiVuedotjs, colour: "#2f9e6e" };

/** What can be started, the most used first. */
const KINDS: Kind[] = [
  {
    template: PAGE,
    name: "HTML, CSS and JavaScript",
    courses: /\b(html5?|css|javascript|js|web|mern)\b|full.?stack|front.?end/i,
    logo: "html5",
  },
  {
    template: "react",
    name: "React",
    courses: /\b(react|mern|next[. ]?js)\b/i,
    logo: "react",
  },
  {
    template: "react-ts",
    name: "React with TypeScript",
    logo: "react",
  },
  {
    template: "vanilla",
    name: "JavaScript with packages",
    about: PACKAGES,
    courses: /\b(javascript|js|node|mern)\b/i,
    logo: "javascript",
  },
  {
    template: "vanilla-ts",
    name: "TypeScript with packages",
    about: PACKAGES,
    courses: /\btypescript\b/i,
    logo: "typescript",
  },
  { template: "vue", name: "Vue", courses: /\bvue\b/i, logo: VUE },
  { template: "vue-ts", name: "Vue with TypeScript", logo: VUE },
  {
    template: "angular",
    name: "Angular",
    courses: /\bangular\b/i,
    logo: { icon: SiAngular, colour: "#c3002f" },
  },
  {
    template: "svelte",
    name: "Svelte",
    courses: /\bsvelte\b/i,
    logo: { icon: RiSvelteFill, colour: "#e23c00" },
  },
  {
    template: "solid",
    name: "Solid",
    courses: /\bsolid[. ]?js\b/i,
    logo: { icon: SiSolid, colour: "#2c4f7c" },
  },
];

const PAGE_KIND = KINDS[0]!;

/** What the courses of somebody need comes first. */
export function kindsFor(courses: string[]): Kind[] {
  const isNeeded = (kind: Kind) =>
    courses.some((title) => kind.courses?.test(title));
  return [
    ...KINDS.filter(isNeeded),
    ...KINDS.filter((kind) => !isNeeded(kind)),
  ];
}

/** Older drafts can belong to a template that is no longer offered. */
export const kindOf = (template: string): Kind =>
  KINDS.find((kind) => kind.template === template) ?? PAGE_KIND;

export function hrefOf(place: DraftPlace, submissionMode?: string): string {
  if ("assignmentId" in place) {
    const page = submissionMode === "SANDBOX" ? "sandbox" : PAGE;
    return `/playgrounds/${page}?assignmentId=${place.assignmentId}`;
  }
  const { template, name } = place;
  const query = new URLSearchParams();
  if (template !== PAGE) {
    query.set("template", template);
    query.set("name", kindOf(template).name);
  }
  if (name) query.set("draft", name);
  const page = template === PAGE ? PAGE : "sandbox";
  const search = query.toString();
  return `/playgrounds/${page}${search && `?${search}`}`;
}

export function KindLogo({ template }: { template: string }) {
  const { logo } = kindOf(template);
  return (
    <span className="bg-logo-tile rounded-item grid size-11 shrink-0 place-items-center max-md:size-10">
      {typeof logo === "string" ? (
        <img
          src={`/figures/logos/${logo}.svg`}
          alt=""
          width={26}
          height={26}
          className="size-6.5"
        />
      ) : (
        <logo.icon
          aria-hidden
          className="size-6.5"
          style={{ color: logo.colour }}
        />
      )}
    </span>
  );
}
