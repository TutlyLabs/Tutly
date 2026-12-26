import type { LucideIcon } from "lucide-react";
import {
  Binary,
  BookOpen,
  Calculator,
  ChartScatter,
  CodeXml,
  Database,
} from "lucide-react";

/** Marks in /figures/logos. Shown only when the course names the technology. */
const LOGOS: [RegExp, string][] = [
  [/\bmern\b|\breact\b/i, "react"],
  [/\bnext[. ]?js\b/i, "nextjs"],
  [/\bnode(\.?js)?\b/i, "nodejs"],
  [/\bspring\b/i, "spring"],
  [/\btypescript\b/i, "typescript"],
  [/\bjavascript\b|\bjs\b/i, "javascript"],
  [/\bjava\b/i, "java"],
  [/\bpython\b/i, "python"],
  [/\bc\+\+|\bcpp\b/i, "cplusplus"],
  [
    /\bc (programming|language)\b|\b(programming|problem solving) (in|with) c\b/i,
    "c",
  ],
  [/\bmysql\b/i, "mysql"],
  [/\bpostgres(ql)?\b/i, "postgresql"],
  [/\bmongo(db)?\b/i, "mongodb"],
  [/\bhtml5?\b/i, "html5"],
  [/\bgit(hub)?\b/i, "git"],
];

const TOPICS: [RegExp, LucideIcon][] = [
  [/\bdsa\b|data structures?|algorithms?/i, Binary],
  [/\bdbms\b|\bsql\b|databases?|mysql|postgres|mongo/i, Database],
  [/aptitude|placement|reasoning/i, Calculator],
  [/\bpython\b|data (science|analysis)|machine learning/i, ChartScatter],
  [
    /\bweb\b|full.?stack|front.?end|back.?end|\bmern\b|react|javascript|typescript|html|css|node/i,
    CodeXml,
  ],
];

export interface Subject {
  logo?: string;
  icon: LucideIcon;
}

const FOLDER = "/figures/logos/";

/** Stored as the picture of a course when staff choose its mark. */
export const logoImage = (logo: string) => `${FOLDER}${logo}.svg`;

/** The marks staff can choose from. */
export const LOGO_CHOICES = [
  { logo: "javascript", name: "JavaScript" },
  { logo: "html5", name: "HTML" },
  { logo: "react", name: "React" },
  { logo: "nodejs", name: "Node.js" },
  { logo: "python", name: "Python" },
  { logo: "java", name: "Java" },
  { logo: "mysql", name: "MySQL" },
  { logo: "mongodb", name: "MongoDB" },
];

const chosenLogo = (image: string | null | undefined) =>
  LOGO_CHOICES.find(({ logo }) => logoImage(logo) === image)?.logo;

/** Playgrounds and coding platforms only help in such a course. */
export function isAboutCode(courseTitle: string) {
  const { logo, icon } = subjectOf(courseTitle);
  return (
    Boolean(logo) ||
    [Binary, CodeXml, Database].includes(icon) ||
    /\b(cod(e|ing)|program(s|ming|mer)?|software|app development)\b/i.test(
      courseTitle,
    )
  );
}

/** What a course is about: chosen by staff, or as far as its title says it. */
export function subjectOf(courseTitle: string, image?: string | null): Subject {
  const [, named] = LOGOS.find(([words]) => words.test(courseTitle)) ?? [];
  const logo = chosenLogo(image) ?? named;
  const [, icon] = TOPICS.find(([words]) => words.test(courseTitle)) ?? [];
  return { icon: icon ?? BookOpen, logo };
}
