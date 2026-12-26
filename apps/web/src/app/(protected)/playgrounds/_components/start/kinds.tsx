import type { IconType } from "react-icons";
import { RiSvelteFill } from "react-icons/ri";
import { SiAngular, SiSolid, SiVuedotjs } from "react-icons/si";

import type { DraftPlace } from "@/lib/drafts/place";

/** Opens without anything being put together first. */
export const PAGE = "html-css-js";

interface Kind {
  template: string;
  name: string;
  /** In /figures/logos, or a mark in one colour. */
  logo: string | { icon: IconType; colour: string };
}

const VUE = { icon: SiVuedotjs, colour: "#2f9e6e" };

/** What can be started, the most used first. */
export const KINDS: Kind[] = [
  { template: PAGE, name: "HTML, CSS and JavaScript", logo: "html5" },
  { template: "react", name: "React", logo: "react" },
  { template: "react-ts", name: "React with TypeScript", logo: "react" },
  {
    template: "vanilla",
    name: "JavaScript with packages",
    logo: "javascript",
  },
  {
    template: "vanilla-ts",
    name: "TypeScript with packages",
    logo: "typescript",
  },
  { template: "vue", name: "Vue", logo: VUE },
  { template: "vue-ts", name: "Vue with TypeScript", logo: VUE },
  {
    template: "angular",
    name: "Angular",
    logo: { icon: SiAngular, colour: "#c3002f" },
  },
  {
    template: "svelte",
    name: "Svelte",
    logo: { icon: RiSvelteFill, colour: "#e23c00" },
  },
  {
    template: "solid",
    name: "Solid",
    logo: { icon: SiSolid, colour: "#2c4f7c" },
  },
];

const PAGE_KIND = KINDS[0]!;

/** Older drafts can belong to a template that is no longer offered. */
export const kindOf = (template: string): Kind =>
  KINDS.find((kind) => kind.template === template) ?? PAGE_KIND;

export function hrefOf(place: DraftPlace, submissionMode?: string): string {
  if ("assignmentId" in place) {
    if (submissionMode === "CODE")
      return `/exercises/solve?id=${place.assignmentId}`;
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
