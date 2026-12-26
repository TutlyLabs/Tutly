import type { LucideIcon } from "lucide-react";
import {
  Binary,
  BookOpen,
  BriefcaseBusiness,
  Calculator,
  ChartScatter,
  CodeXml,
  Database,
  FlaskConical,
  Globe,
  Languages,
  Music,
  Palette,
  Scale,
  School,
  Sigma,
  Stethoscope,
} from "lucide-react";

import { isAboutCode } from "@tutly/utils/about-code";

/** Marks in /figures/logos. Shown only when the course names the technology. */
const LOGOS: [RegExp, string][] = [
  [/\bmern\b|\breact\b/i, "react"],
  [/\bnext[. ]?js\b/i, "nextjs"],
  [/\bnode(\.?js)?\b/i, "nodejs"],
  [/\bspring (boot|framework)\b/i, "spring"],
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

/** Every other subject, in this order: "Business English" is a language. */
const SUBJECTS: {
  subject: string;
  name: string;
  icon: LucideIcon;
  words: RegExp;
}[] = [
  {
    subject: "language",
    name: "Language",
    icon: Languages,
    words:
      /\b(english|hindi|telugu|tamil|kannada|malayalam|marathi|bengali|urdu|sanskrit|french|german|spanish|japanese|languages?|grammar|ielts|toefl|communication skills)\b/i,
  },
  {
    subject: "health",
    name: "Nursing and health",
    icon: Stethoscope,
    words:
      /\b(nursing|nurses?|midwife(ry)?|gnm|anm|medical|medicine|mbbs|clinical|patients?|pharmac(y|ology)|physiotherapy|healthcare|(community|public|mental|child) health|first aid)\b/i,
  },
  {
    subject: "maths",
    name: "Maths",
    icon: Sigma,
    words:
      /\b(math(s|ematics)?|algebra|calculus|geometry|trigonometry|statistics|probability)\b/i,
  },
  {
    subject: "law",
    name: "Law",
    icon: Scale,
    words: /\b(laws?|legal|constitution(al)?|jurisprudence)\b/i,
  },
  {
    subject: "world",
    name: "Geography and history",
    icon: Globe,
    words:
      /\b(geography|history|civics|political science|social (studies|sciences?))\b/i,
  },
  {
    subject: "science",
    name: "Science",
    icon: FlaskConical,
    words:
      /\b(physics|chemistry|biology|botany|zoology|anatomy|physiology|(?<!(political|social|computer) )sciences?)\b/i,
  },
  {
    subject: "music",
    name: "Music",
    icon: Music,
    words: /\b(music|guitar|piano|keyboard|violin|tabla|singing|vocals?)\b/i,
  },
  {
    subject: "art",
    name: "Art",
    icon: Palette,
    words:
      /\b((fine |visual )?arts?|drawing|painting|sketching|photography|(graphic|fashion|interior) design)\b/i,
  },
  {
    subject: "business",
    name: "Business",
    icon: BriefcaseBusiness,
    words:
      /\b(business|commerce|management|marketing|finance|account(s|ing|ancy)|economics|entrepreneurship|mba)\b/i,
  },
  {
    subject: "school",
    name: "School",
    icon: School,
    words:
      /\b(class|grade|standard) (\d{1,2}|[ivx]+)\b|\b\d{1,2}(st|nd|rd|th) (class|grade|standard)\b|\b(school|kindergarten|cbse|icse)\b/i,
  },
];

export interface Subject {
  logo?: string;
  icon: LucideIcon;
  /** The file for what the title says, one of `MARKS` or none. */
  image: string | null;
}

/** Stored as the picture of a course when staff choose its mark. */
export const logoImage = (logo: string) => `/figures/logos/${logo}.svg`;
const subjectImage = (subject: string) => `/figures/subjects/${subject}.svg`;

const LOGO_CHOICES = [
  { logo: "javascript", name: "JavaScript" },
  { logo: "html5", name: "HTML" },
  { logo: "react", name: "React" },
  { logo: "nodejs", name: "Node.js" },
  { logo: "python", name: "Python" },
  { logo: "java", name: "Java" },
  { logo: "mysql", name: "MySQL" },
  { logo: "mongodb", name: "MongoDB" },
];

export interface Mark {
  name: string;
  image: string;
}

const CODE_MARKS: Mark[] = LOGO_CHOICES.map(({ logo, name }) => ({
  name,
  image: logoImage(logo),
}));
const SUBJECT_MARKS: Mark[] = SUBJECTS.map(({ subject, name }) => ({
  name,
  image: subjectImage(subject),
}));

/** The marks staff can choose from, the likely ones first. */
export const marksFor = (courseTitle: string) =>
  isAboutCode(courseTitle)
    ? [...CODE_MARKS, ...SUBJECT_MARKS]
    : [...SUBJECT_MARKS, ...CODE_MARKS];

const matches =
  (text: string) =>
  ([words]: readonly [RegExp, unknown]) =>
    words.test(text);

/** What a course is about: chosen by staff, or as far as its title says it. */
export function subjectOf(courseTitle: string, image?: string | null): Subject {
  const chosen = SUBJECTS.find(
    ({ subject }) => subjectImage(subject) === image,
  );
  if (chosen) return { icon: chosen.icon, image: subjectImage(chosen.subject) };

  const chosenLogo = LOGO_CHOICES.find(({ logo }) => logoImage(logo) === image);
  const logo = chosenLogo?.logo ?? LOGOS.find(matches(courseTitle))?.[1];
  const topic = TOPICS.find(matches(courseTitle))?.[1];
  const named =
    logo || topic || isAboutCode(courseTitle)
      ? undefined
      : SUBJECTS.find(({ words }) => words.test(courseTitle));
  return {
    icon:
      topic ?? named?.icon ?? (isAboutCode(courseTitle) ? CodeXml : BookOpen),
    logo,
    image: logo ? logoImage(logo) : named ? subjectImage(named.subject) : null,
  };
}
