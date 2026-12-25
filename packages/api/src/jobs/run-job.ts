import type { JobContext, JobDefinition } from "./define";
import { PermanentJobError } from "./define";
import { getSealSecret, seal, unseal } from "./seal";

/** What is stored in Redis for one job. */
export type StoredInput = { sealed: string } | { input: unknown };

/** Null when the input must be encrypted and there is no secret to do it. */
export function storeInput(
  job: JobDefinition<never>,
  input: unknown,
): StoredInput | null {
  if (!job.sensitive) return { input };
  const secret = getSealSecret();
  return secret ? { sealed: seal(input, secret) } : null;
}

function readInput(stored: StoredInput): unknown {
  if ("input" in stored) return stored.input;
  const secret = getSealSecret();
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return unseal(stored.sealed, secret);
}

export async function runStored(
  job: JobDefinition,
  stored: StoredInput,
  context: JobContext,
): Promise<unknown> {
  const parsed = job.input.safeParse(readInput(stored));
  if (!parsed.success) {
    throw new PermanentJobError(`invalid input for ${job.name}`);
  }
  return job.run(parsed.data, context);
}
