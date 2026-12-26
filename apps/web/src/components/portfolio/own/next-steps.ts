import type { Page } from "../types";
import { rowsOf, textOf } from "../types";

export type Editor =
  | "intro"
  | "work"
  | "links"
  | "skills"
  | "experience"
  | "about";

export interface Step {
  editor: Editor;
  icon: "person" | "pen" | "link";
  title: string;
  text: string;
  action: string;
}

const hasAny = (value: unknown) =>
  Object.keys((value ?? {}) as object).some((key) => textOf(value, key));

/** What could still be added, the most useful first. Never more than three. */
export function nextSteps(page: Page): Step[] {
  const { profile } = page;
  const steps: (Step | false)[] = [
    !page.image && {
      editor: "intro",
      icon: "person",
      title: "A picture",
      text: "People remember a face",
      action: "Add",
    },
    !profile?.headline?.trim() && {
      editor: "intro",
      icon: "pen",
      title: "One line",
      text: "What do you like to do?",
      action: "Write",
    },
    !hasAny(profile?.socialLinks) &&
      !hasAny(profile?.professionalProfiles) && {
        editor: "links",
        icon: "link",
        title: "Your other pages",
        text: "LinkedIn, GitHub or a website, only if you have one",
        action: "Add",
      },
    !profile?.aboutMe?.trim() && {
      editor: "about",
      icon: "pen",
      title: "About you",
      text: "Two or three sentences are enough",
      action: "Write",
    },
    rowsOf(profile?.experiences).length === 0 && {
      editor: "experience",
      icon: "pen",
      title: "Experience",
      text: "An internship, a club, a job in the holidays",
      action: "Add",
    },
    (page.proof?.skills.length ?? 0) === 0 &&
      (profile?.skills.length ?? 0) === 0 && {
        editor: "skills",
        icon: "pen",
        title: "Skills",
        text: "Tutly counts them from your work. You can add others",
        action: "Add",
      },
  ];
  return steps.filter((step) => step !== false).slice(0, 3);
}
