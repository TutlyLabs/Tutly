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
  [/\bnext\.?js\b/i, "nextjs"],
  [/\bnode(\.?js)?\b/i, "nodejs"],
  [/\bspring\b/i, "spring"],
  [/\btypescript\b/i, "typescript"],
  [/\bjavascript\b/i, "javascript"],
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

export type Topic = "web" | "dsa" | "db" | "python" | "aptitude" | "general";

const TOPICS: [RegExp, Topic, LucideIcon][] = [
  [/\bdsa\b|data structures?|algorithms?/i, "dsa", Binary],
  [/\bdbms\b|\bsql\b|databases?|mysql|postgres|mongo/i, "db", Database],
  [/aptitude|placement|reasoning/i, "aptitude", Calculator],
  [
    /\bpython\b|data (science|analysis)|machine learning/i,
    "python",
    ChartScatter,
  ],
  [
    /\bweb\b|full.?stack|front.?end|back.?end|\bmern\b|react|javascript|typescript|html|css|node/i,
    "web",
    CodeXml,
  ],
];

export interface Subject {
  topic: Topic;
  logo?: string;
  icon: LucideIcon;
}

/** What a course is about, as far as its own title says it. */
export function subjectOf(courseTitle: string): Subject {
  const [, logo] = LOGOS.find(([words]) => words.test(courseTitle)) ?? [];
  const [, topic, icon] =
    TOPICS.find(([words]) => words.test(courseTitle)) ??
    ([null, "general", BookOpen] as const);
  return { topic, icon, logo };
}
