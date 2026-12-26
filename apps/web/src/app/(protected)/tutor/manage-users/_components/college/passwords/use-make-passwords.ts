import { useState } from "react";

import { api } from "@/trpc/react";

export interface FirstPassword {
  name: string;
  username: string;
  oneTimePassword: string;
}

/** Each one takes the server a moment, so they come in small groups. */
const AT_ONCE = 20;

interface State {
  made: FirstPassword[];
  /** People who have an own password by now, or were disabled. */
  skipped: number;
  /** Still without one, also after a failure on the way. */
  left: string[];
  isWorking: boolean;
  error: unknown;
}

const START: State = {
  made: [],
  skipped: 0,
  left: [],
  isWorking: false,
  error: null,
};

export function useMakePasswords() {
  const [state, setState] = useState(START);
  const { client } = api.useUtils();
  /** What was made before a failure stays, because it is shown only once. */
  const make = async (userIds: readonly string[]) => {
    let left = [...userIds];
    setState((now) => ({ ...now, left, isWorking: true, error: null }));
    try {
      while (left.length > 0) {
        const { issued, skipped } =
          await client.users.issueOneTimePasswords.mutate({
            userIds: left.slice(0, AT_ONCE),
          });
        left = left.slice(AT_ONCE);
        const rest = left;
        setState((now) => ({
          ...now,
          made: [...now.made, ...issued],
          skipped: now.skipped + skipped.length,
          left: rest,
        }));
      }
      setState((now) => ({ ...now, isWorking: false }));
    } catch (error) {
      setState((now) => ({ ...now, isWorking: false, error }));
    }
  };
  return {
    ...state,
    make,
    goOn: () => make(state.left),
    reset: () => setState(START),
  };
}
