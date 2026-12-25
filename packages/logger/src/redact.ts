export const REDACT_CENSOR = "[REDACTED]";

const TRUNCATED = "[TRUNCATED]";
const MAX_DEPTH = 6;
const MAX_ENTRIES = 100;
const MAX_STRING = 4_000;
const MAX_STACK_FRAMES = 30;

/** Compared after lowercasing and dropping `_` and `-`. */
const SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  "hash",
  "otp",
  "pwd",
  "phone",
  "phonenumber",
  "mobile",
  "whatsapp",
  "email",
  "emails",
  "emailaddress",
  "body",
  "rawbody",
  "requestbody",
  "responsebody",
  "input",
  "rawinput",
  "payloadbody",
  "sessionid",
  "setcookie",
]);

const SENSITIVE_SUFFIX =
  /(?:password|passwd|passwordhash|passphrase|secret|token|apikey|accesskey|secretkey|privatekey|credentials?|authorization|cookies?|email)$/;

export function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[_-]/g, "");
  return SENSITIVE_KEYS.has(normalized) || SENSITIVE_SUFFIX.test(normalized);
}

interface Scrubber {
  /** Cheap substring test, so clean lines skip the pattern. */
  hint: readonly string[];
  pattern: RegExp;
  replacement: string;
}

const SCRUBBERS: readonly Scrubber[] = [
  {
    hint: ["://"],
    pattern: /([a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/:@"'\\]{0,128}:[^\s/@"'\\]{1,256}@/gi,
    replacement: `$1${REDACT_CENSOR}@`,
  },
  {
    hint: ["@", "%40"],
    pattern:
      /[a-z0-9._+-]{1,64}(?:@|%40)[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){0,4}\.[a-z]{2,24}\b/gi,
    replacement: REDACT_CENSOR,
  },
  {
    hint: ["eyJ"],
    pattern: /\beyJ[\w-]{8,}\.[\w-]+(?:\.[\w-]*)?/g,
    replacement: REDACT_CENSOR,
  },
  {
    hint: ["earer ", "asic ", "EARER ", "ASIC "],
    pattern: /\b(Bearer|Basic)\s+[\w.~+/=-]{8,}/gi,
    replacement: `$1 ${REDACT_CENSOR}`,
  },
  {
    hint: ["tutly_sk_"],
    pattern: /\btutly_sk_[\w-]+/g,
    replacement: REDACT_CENSOR,
  },
  {
    hint: ["="],
    pattern:
      /([?&](?:[\w-]{0,40}(?:token|secret|signature|password|credential)|code|key|sig)=)[^&\s"'\\]+/gi,
    replacement: `$1${REDACT_CENSOR}`,
  },
];

/** Safe to run on serialized JSON: no pattern can consume a quote or backslash. */
export function scrubText(text: string): string {
  let out = text;
  for (const { hint, pattern, replacement } of SCRUBBERS) {
    if (hint.some((part) => out.includes(part))) out = out.replace(pattern, replacement);
  }
  return out;
}

const truncate = (value: string): string =>
  value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}${TRUNCATED}` : value;

// Prisma puts the whole query, arguments included, between the first and last line.
function errorMessage(error: Error): string {
  if (!error.name.startsWith("PrismaClient")) return error.message;
  const lines = error.message
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const invocation = /Invalid `[^`]{1,200}` invocation/.exec(error.message)?.[0];
  const last = lines[lines.length - 1] ?? "";
  return invocation && !last.startsWith("Invalid `") ? `${invocation}: ${last}` : last;
}

const stackFrames = (stack: string | undefined): string =>
  (stack ?? "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line))
    .slice(0, MAX_STACK_FRAMES)
    .join("\n");

/**
 * Allow-list, because HTTP client errors carry the request, headers and body
 * as enumerable properties.
 */
export function serializeError(error: Error, depth = 0): Record<string, unknown> {
  const source = error as Error & Record<string, unknown>;
  const message = truncate(scrubText(errorMessage(error)));
  const frames = stackFrames(error.stack);
  const out: Record<string, unknown> = {
    type: error.name,
    message,
    stack: frames ? `${error.name}: ${message}\n${frames}` : `${error.name}: ${message}`,
  };
  for (const key of ["code", "status", "statusCode", "errno", "syscall"]) {
    const value = source[key];
    if (typeof value === "string" || typeof value === "number") out[key] = value;
  }
  if (depth < 3) {
    if (error.cause instanceof Error) out.cause = serializeError(error.cause, depth + 1);
    if (Array.isArray(source.errors)) {
      const nested = source.errors.filter((item): item is Error => item instanceof Error);
      if (nested.length > 0) {
        out.errors = nested.slice(0, 5).map((item) => serializeError(item, depth + 1));
      }
    }
  }
  return out;
}

function sanitizeValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (typeof value === "string") return truncate(value);
  if (typeof value === "bigint") return value.toString();
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Error) return serializeError(value);
  if (value instanceof Date) return value;
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return "[Binary]";
  if (depth >= MAX_DEPTH) return TRUNCATED;
  if (seen.has(value)) return "[Circular]";
  seen.add(value);
  try {
    if (value instanceof Map || value instanceof Headers) {
      return sanitizeEntries([...(value as Map<unknown, unknown>).entries()], depth, seen);
    }
    if (Array.isArray(value) || value instanceof Set) {
      const items = [...value];
      const out = items.slice(0, MAX_ENTRIES).map((item) => sanitizeValue(item, depth + 1, seen));
      return items.length > MAX_ENTRIES ? [...out, TRUNCATED] : out;
    }
    return sanitizeEntries(Object.entries(value), depth, seen);
  } finally {
    seen.delete(value);
  }
}

function sanitizeEntries(
  entries: [unknown, unknown][],
  depth: number,
  seen: WeakSet<object>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [rawKey, value] of entries.slice(0, MAX_ENTRIES)) {
    const key = String(rawKey);
    out[key] =
      isSensitiveKey(key) && value !== null && value !== undefined
        ? REDACT_CENSOR
        : sanitizeValue(value, depth + 1, seen);
  }
  return out;
}

export function sanitize(value: Record<string, unknown>): Record<string, unknown> {
  return sanitizeValue(value, 0, new WeakSet()) as Record<string, unknown>;
}
