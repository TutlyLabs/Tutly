export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;
/** Earlier addresses are kept for good, so there is a limit to them. */
export const MAX_PREVIOUS_HANDLES = 5;

/** Would read as an official page, or clash with an address of the app. */
const RESERVED = new Set(
  "about account admin administrator api app apps auth billing blog certificate certificates community contact courses dashboard demo docs edit faculty help home hod instructor instructors login logout me mentor mentors moderator new notifications null official owner principal privacy profile profiles root security settings share sign-in signin signup staff student students superadmin support system teacher team terms test tutly undefined user users verified view www".split(
    " ",
  ),
);

export type HandleProblem =
  | "LENGTH"
  | "CHARACTERS"
  | "CONTAINS_USERNAME"
  | "RESERVED"
  | "TAKEN"
  | "TOO_MANY_CHANGES";

export const HANDLE_PROBLEMS: Record<HandleProblem, string> = {
  LENGTH: `Use ${HANDLE_MIN} to ${HANDLE_MAX} characters`,
  CHARACTERS: "Use letters, numbers and single hyphens between them",
  CONTAINS_USERNAME: "Your link cannot contain your username",
  RESERVED: "This link is reserved",
  TAKEN: "This link is taken",
  TOO_MANY_CHANGES:
    "You have changed your link too often. You can still go back to an earlier one",
};

export const normalizeHandle = (input: string) => input.trim().toLowerCase();

const lettersAndDigits = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * What is wrong with the words themselves, or `null`. The address may not give
 * the username away, hyphens or not.
 */
export function handleProblem(
  handle: string,
  username: string,
): HandleProblem | null {
  if (handle.length < HANDLE_MIN || handle.length > HANDLE_MAX) return "LENGTH";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle)) return "CHARACTERS";
  const secret = lettersAndDigits(username);
  if (secret && lettersAndDigits(handle).includes(secret))
    return "CONTAINS_USERNAME";
  if (RESERVED.has(handle)) return "RESERVED";
  return null;
}

/**
 * Ideas from the name, best first. Empty when the name has no Latin letters.
 * More than are shown, because some will be taken.
 */
export function suggestHandles(name: string, username: string): string[] {
  const words = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  const first = words[0];
  if (!first) return [];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const base = last ? `${first}-${last}` : first;
  const ideas = [
    ...(last
      ? [base, `${first}${last}`, `${first}-${last.charAt(0)}`]
      : [first]),
    `${base}-dev`,
    `${first}-builds`,
    `hey-${first}`,
    ...[2, 3, 4, 5, 6, 7, 8, 9].map((number) => `${base}-${number}`),
  ];
  return [...new Set(ideas)].filter(
    (idea) => handleProblem(idea, username) === null,
  );
}
