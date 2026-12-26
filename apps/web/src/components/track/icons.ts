import { createElement } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Brain,
  Calculator,
  CodeXml,
  Dumbbell,
  FlaskConical,
  Footprints,
  GraduationCap,
  Guitar,
  Languages,
  Layers,
  Leaf,
  Moon,
  Music,
  Palette,
  Ruler,
  Sigma,
  Stethoscope,
  Target,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  "book-open": BookOpen,
  brain: Brain,
  calculator: Calculator,
  "code-xml": CodeXml,
  dumbbell: Dumbbell,
  "flask-conical": FlaskConical,
  footprints: Footprints,
  "graduation-cap": GraduationCap,
  guitar: Guitar,
  languages: Languages,
  layers: Layers,
  leaf: Leaf,
  moon: Moon,
  music: Music,
  palette: Palette,
  ruler: Ruler,
  sigma: Sigma,
  stethoscope: Stethoscope,
  target: Target,
};

/** The stored name of an icon as a picture. */
export const trackerIcon = (name: string, className?: string) =>
  createElement(ICONS[name] ?? Target, { className, "aria-hidden": true });

/** The first word that fits decides. */
const WORDS: [RegExp, string][] = [
  [/\b(?:sleep|asleep|bed|midnight)\b/i, "moon"],
  [/\b(?:walk|steps|run|running)\b/i, "footprints"],
  [/\b(?:gym|workout|push-?ups?|yoga|exercise)\b/i, "dumbbell"],
  [/\b(?:guitar|fingerstyle)\b/i, "guitar"],
  [/\b(?:music|piano|sing|singing|violin|tabla|riyaz|drums?)\b/i, "music"],
  [/\b(?:draw|drawing|sketch|sketches|paint|painting)\b/i, "palette"],
  [
    /\b(?:english|hindi|german|french|japanese|words|vocabulary)\b/i,
    "languages",
  ],
  [
    /\b(?:dsa|code|coding|java|python|react|leetcode|programming)\b/i,
    "code-xml",
  ],
  [/\b(?:sql|dbms|databases?)\b/i, "layers"],
  [/\b(?:maths?|algebra|calculus)\b/i, "sigma"],
  [/\baptitude\b/i, "calculator"],
  [/\bbiology\b/i, "leaf"],
  [/\b(?:physics|chemistry|science|lab)\b/i, "flask-conical"],
  [/\b(?:gate|exam|placement|upsc|cat)\b/i, "graduation-cap"],
  [/\b(?:read|reading|books?|pages|chapters?|syllabus)\b/i, "book-open"],
  [/\b(?:meditate|meditation|revise|revision)\b/i, "brain"],
];

export const iconFor = (title: string): string =>
  WORDS.find(([words]) => words.test(title))?.[1] ?? "target";
