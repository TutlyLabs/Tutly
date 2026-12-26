import SuperJSON from "superjson";

const KEY = "tutly:session";

interface Session {
  user: unknown;
  session: { expiresAt?: Date; impersonatedBy?: string | null } | null;
}

interface SessionState {
  data: Session | null;
  error: { status?: number } | null;
  isPending: boolean;
}

/** The part of the auth client's store that is needed here. */
interface SessionStore {
  get: () => SessionState;
  set: (state: SessionState) => void;
  listen: (listener: (state: SessionState) => void) => () => void;
}

const read = (): Session | null => {
  try {
    const text = localStorage.getItem(KEY);
    return text ? SuperJSON.parse<Session>(text) : null;
  } catch {
    return null;
  }
};

const write = (session: Session) => {
  try {
    localStorage.setItem(KEY, SuperJSON.stringify(session));
  } catch {
    // Without storage there is nothing to go on with, as before.
  }
};

export const forgetSession = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage is switched off.
  }
};

/** No answer, or one from a server in trouble. A "no" is an answer. */
const isUnreachable = (error: SessionState["error"]) =>
  error !== null && (!error.status || error.status >= 500);

/**
 * Without a connection the app opens for the person who was signed in last, to
 * show what is on the device. Every request is still checked by the server, and
 * as soon as it answers, its answer counts.
 */
export function keepSessionOffline(store: SessionStore, now = Date.now) {
  return store.listen((state) => {
    const { data, error, isPending } = state;
    if (isPending) return;
    if (data) {
      if (!error && !data.session?.impersonatedBy) write(data);
      return;
    }
    if (!error) return forgetSession();
    if (!isUnreachable(error)) return;
    const known = read();
    const expiresAt = known?.session?.expiresAt?.getTime() ?? 0;
    if (known && expiresAt > now()) store.set({ ...state, data: known });
  });
}
