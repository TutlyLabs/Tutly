const KEY = "push_token";

/** The token this phone registered, kept so that sign-out can remove it. */
export const pushToken = {
  get: () => localStorage.getItem(KEY),
  set: (token: string) => localStorage.setItem(KEY, token),
  clear: () => localStorage.removeItem(KEY),
};
