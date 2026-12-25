import { compare, genSalt, hash as bcryptHash } from "bcryptjs";

/** Argon2id. Peak memory is `memoryCost` KiB times the libuv pool size (4). */
export const ARGON2_PARAMS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

const BCRYPT = /^\$2[aby]\$/;
const ARGON2ID = /^\$argon2id\$v=\d+\$m=(\d+),t=(\d+),p=(\d+)\$/;

/**
 * Loaded on first use, not at import, so a broken or missing native binary
 * cannot stop this module (and therefore sign-in for bcrypt accounts) from
 * loading. Argon2 hashing and Argon2 verification then fail on their own.
 */
type Argon2 = typeof import("@node-rs/argon2");
let argon2Module: Promise<Argon2> | null = null;
function argon2(): Promise<Argon2> {
  return (argon2Module ??= import("@node-rs/argon2"));
}

/** Writes bcrypt for now; a later release switches new hashes to Argon2id. */
export async function hashPassword(password: string): Promise<string> {
  return bcryptHash(password, await genSalt(10));
}

export async function verifyPassword(data: {
  password: string;
  hash: string;
}): Promise<boolean> {
  // bcrypt is pure JavaScript and always available, so existing accounts keep
  // signing in even if the Argon2 binary cannot load.
  if (BCRYPT.test(data.hash)) return compare(data.password, data.hash);
  if (!data.hash.startsWith("$argon2")) return false;
  try {
    const { verify } = await argon2();
    return await verify(data.hash, data.password);
  } catch {
    return false;
  }
}

/** True for bcrypt hashes and for Argon2id hashes with other parameters. */
export function needsRehash(stored: string): boolean {
  const params = ARGON2ID.exec(stored);
  if (!params) return true;
  const [memoryCost, timeCost, parallelism] = params.slice(1).map(Number);
  return (
    memoryCost !== ARGON2_PARAMS.memoryCost ||
    timeCost !== ARGON2_PARAMS.timeCost ||
    parallelism !== ARGON2_PARAMS.parallelism
  );
}
