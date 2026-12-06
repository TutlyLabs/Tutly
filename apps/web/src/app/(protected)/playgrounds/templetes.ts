import { IoLogoHtml5 } from "react-icons/io5";
import { RiReactjsFill, RiSvelteFill } from "react-icons/ri";
import {
  SiAngular,
  SiJavascript,
  SiSolid,
  SiTypescript,
  SiVuedotjs,
} from "react-icons/si";

export interface Template {
  name: string;
  description: string;
  icon: any;
  color: string;
  template: string;
}

// Browser-runnable templates only.
export const templates: Template[] = [
  {
    name: "Static",
    description: "HTML and CSS",
    icon: IoLogoHtml5,
    color: "text-primary",
    template: "static",
  },
  {
    name: "Vanilla",
    description: "HTML, CSS, and JavaScript",
    icon: SiJavascript,
    color: "text-primary",
    template: "vanilla",
  },
  {
    name: "Vanilla TS",
    description: "Vanilla with TypeScript",
    icon: SiTypescript,
    color: "text-primary",
    template: "vanilla-ts",
  },
  {
    name: "React",
    description: "React (Parcel)",
    icon: RiReactjsFill,
    color: "text-primary",
    template: "react",
  },
  {
    name: "React TS",
    description: "React with TypeScript (Parcel)",
    icon: SiTypescript,
    color: "text-primary",
    template: "react-ts",
  },
  {
    name: "Vue",
    description: "Vue.js framework",
    icon: SiVuedotjs,
    color: "text-primary",
    template: "vue",
  },
  {
    name: "Vue TS",
    description: "Vue with TypeScript",
    icon: SiTypescript,
    color: "text-primary",
    template: "vue-ts",
  },
  {
    name: "Angular",
    description: "Angular framework",
    icon: SiAngular,
    color: "text-primary",
    template: "angular",
  },
  {
    name: "Svelte",
    description: "Svelte framework",
    icon: RiSvelteFill,
    color: "text-primary",
    template: "svelte",
  },
  {
    name: "Solid",
    description: "SolidJS framework",
    icon: SiSolid,
    color: "text-primary",
    template: "solid",
  },
];
