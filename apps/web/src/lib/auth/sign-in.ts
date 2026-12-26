import { setBearerToken } from "@/lib/bearer-token";
import { authClient } from "@/server/auth/client";

/** Signs in with a roll number or an email address, whichever was typed. */
export function signInWithPassword(name: string, password: string) {
  const options = {
    onSuccess: ({ response }: { response: Response }) => {
      const token = response.headers.get("set-auth-token");
      if (token) setBearerToken(token);
    },
  };
  return name.includes("@")
    ? authClient.signIn.email(
        { email: name, password, rememberMe: true },
        options,
      )
    : authClient.signIn.username(
        { username: name, password, rememberMe: true },
        options,
      );
}

const NOT_RIGHT = new Set([400, 401, 422]);

/** Never says which of the two is wrong. */
export function signInProblem(
  name: string,
  error?: { status?: number; message?: string } | null,
) {
  if (error?.status && NOT_RIGHT.has(error.status))
    return name.includes("@")
      ? "The email address or the password is not right."
      : "The number or the password is not right.";
  // The wait is written for people.
  if (error?.status === 429 && error.message) return error.message;
  return "Could not sign in. Check your connection and try again.";
}

/** Why another service did not let somebody in. Nothing when they went back. */
export function otherServiceProblem(code: string) {
  if (code === "access_denied") return undefined;
  if (code === "signup_disabled")
    return "Nobody here has that address. Sign in with your roll number.";
  if (code === "WAY_IN_IS_OFF")
    return "Your college does not use this. Sign in with your password.";
  return "That did not work. Try again, or sign in with your password.";
}
