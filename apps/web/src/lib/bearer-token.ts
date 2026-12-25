import { isNative } from "./native";

const BEARER_TOKEN_KEY = "bearer_token";

/** Only the native shell needs a readable token; browsers use the cookie. */
export function getBearerToken(): string {
  if (!isNative()) return "";
  return window.localStorage.getItem(BEARER_TOKEN_KEY) ?? "";
}

export function setBearerToken(token: string) {
  if (isNative()) window.localStorage.setItem(BEARER_TOKEN_KEY, token);
}

export function clearBearerToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(BEARER_TOKEN_KEY);
}

/** Browsers signed in before this change still hold a copy. */
export function dropBrowserBearerToken() {
  if (typeof window !== "undefined" && !isNative()) clearBearerToken();
}
