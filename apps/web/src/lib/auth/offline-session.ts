import SuperJSON from "superjson";

const KEY = "tutly:session";

interface KnownSession {
  session: { expiresAt?: Date; impersonatedBy?: string | null } | null;
}

export interface SessionState<Session extends KnownSession = KnownSession> {
  data: Session | null;
  error: { status?: number } | null;
  isPending: boolean;
}

export const forgetSession = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage is switched off, so nothing was kept.
  }
};

/** Keeps who is signed in, and forgets it when the server says "nobody". */
export function rememberSession({ data, error, isPending }: SessionState) {
  if (isPending || error) return;
  if (!data) return forgetSession();
  if (data.session?.impersonatedBy) return;
  try {
    localStorage.setItem(KEY, SuperJSON.stringify(data));
  } catch {
    // Without storage the app needs a connection, as before.
  }
}

/** No answer, or one from a server in trouble. A "no" is an answer. */
const isUnreachable = (error: SessionState["error"]) =>
  error !== null && (!error.status || error.status >= 500);

/**
 * Who was signed in last, only while the server cannot be reached. It shows
 * what is on the device; every request is still checked by the server, and as
 * soon as it answers, its answer counts.
 */
export function recallSession<Session extends KnownSession>(
  { data, error, isPending }: SessionState<Session>,
  now = Date.now(),
): Session | null {
  if (data || isPending || !isUnreachable(error)) return null;
  try {
    const text = localStorage.getItem(KEY);
    const known = text ? SuperJSON.parse<Session>(text) : null;
    const expiresAt = known?.session?.expiresAt?.getTime() ?? 0;
    return expiresAt > now ? known : null;
  } catch {
    return null;
  }
}
