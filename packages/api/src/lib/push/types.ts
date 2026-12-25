export interface PushMessage {
  title: string;
  body: string;
  /** Path to open in the app. */
  url: string;
  /** A second message with the same id replaces the first on the phone. */
  collapseId: string;
}

/**
 * - `dead`: the phone no longer accepts messages; forget its token.
 * - `retry`: the service had a problem; try again later.
 * - `failed`: refused, and trying again will not help.
 */
export type PushOutcome = "sent" | "dead" | "retry" | "failed";

export interface PushTarget {
  token: string;
  message: PushMessage;
}

/** One outcome per target, in the same order. Never rejects. */
export type PushSender = (
  targets: readonly PushTarget[],
) => Promise<PushOutcome[]>;
