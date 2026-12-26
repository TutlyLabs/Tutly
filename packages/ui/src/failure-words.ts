const NO_ANSWER = /failed to fetch|network ?error|load failed/i;

/** Lists of wrong fields and codes are for programs, not for people. */
const isForPeople = (message: unknown): message is string =>
  typeof message === "string" &&
  message.trim() !== "" &&
  !/^\s*[[{]/.test(message) &&
  !/^[A-Z_]+$/.test(message) &&
  !NO_ANSWER.test(message);

interface Refusal {
  message?: unknown;
  /** From an API call, or straight from the sign-in service. */
  data?: { httpStatus?: number } | null;
  status?: unknown;
}

function refusalOf(error: unknown) {
  if (typeof error !== "object" || error === null) return null;
  const { data, status, message } = error as Refusal;
  const code = data?.httpStatus ?? status;
  return typeof code === "number" && code >= 400 && code < 500
    ? { code, message }
    : null;
}

/**
 * What to tell somebody about a failure. Words of the server are shown when it
 * refused something. Details of a crash stay inside. A string is shown as it
 * is: the caller chose it.
 */
export function failureWords(error: unknown, doing?: string): string {
  if (isForPeople(error)) return error;
  const refusal = refusalOf(error);
  if (refusal && isForPeople(refusal.message)) return refusal.message;
  if (refusal?.code === 401) return "You were signed out. Sign in again.";

  const failed = doing ? `Could not ${doing}.` : "That did not work.";
  const message = error instanceof Error ? error.message : error;
  const offline =
    (typeof message === "string" && NO_ANSWER.test(message)) ||
    (typeof navigator !== "undefined" && navigator.onLine === false);
  return `${failed} ${offline ? "Check your connection." : "Try again."}`;
}
