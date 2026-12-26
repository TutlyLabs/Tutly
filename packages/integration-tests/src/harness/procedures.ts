import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { appRouter } from "@tutly/api";

import type { Api } from "./session";

type Json = Record<string, unknown>;
export type Known = Record<string, unknown>;

export interface Procedure {
  path: string;
  type: "query" | "mutation";
  /** The JSON schema of each input it reads. */
  inputs: Json[];
}

const DATE = "x-date";
const toJson = (schema: unknown) =>
  z.toJSONSchema(schema as z.ZodType, {
    io: "input",
    unrepresentable: "any",
    override: ({ zodSchema, jsonSchema }) => {
      if (zodSchema._zod.def.type === "date") jsonSchema.format = DATE;
    },
  }) as Json;

/** Every procedure of the API, also those that are written tomorrow. */
export const procedures: Procedure[] = Object.entries(
  appRouter._def.procedures as unknown as Record<
    string,
    { _def: { type: Procedure["type"]; inputs: unknown[] } }
  >,
).map(([path, { _def }]) => ({
  path,
  type: _def.type,
  inputs: _def.inputs.map(toJson),
}));

function valueOf(schema: Json, key: string, known: Known, root: Json): unknown {
  if (typeof schema.$ref === "string") {
    const name = schema.$ref.split("/").pop()!;
    const found = (root.$defs as Record<string, Json> | undefined)?.[name];
    return found ? valueOf(found, key, known, root) : undefined;
  }
  if (key in known && schema.type !== "object") {
    const value = known[key];
    return schema.type === "array" && !Array.isArray(value) ? [value] : value;
  }
  const options = (schema.anyOf ?? schema.oneOf) as Json[] | undefined;
  if (options) {
    const option = options.find(({ type }) => type !== "null") ?? options[0]!;
    return valueOf(option, key, known, root);
  }
  if (Array.isArray(schema.allOf)) {
    const parts = (schema.allOf as Json[]).map((part) =>
      valueOf(part, key, known, root),
    );
    return Object.assign({}, ...parts) as Json;
  }
  if ("const" in schema) return schema.const;
  if (Array.isArray(schema.enum)) return schema.enum[0];
  if (schema.format === DATE) return new Date("2026-12-16T12:00:00+05:30");
  if (schema.type === "object") {
    const properties = (schema.properties ?? {}) as Record<string, Json>;
    const required = new Set((schema.required ?? []) as string[]);
    return Object.fromEntries(
      Object.entries(properties)
        .filter(([name]) => required.has(name) || name in known)
        .map(([name, part]) => [name, valueOf(part, name, known, root)]),
    );
  }
  if (schema.type === "array") {
    const count = Number(schema.minItems ?? 0);
    return Array.from({ length: count }, () =>
      valueOf((schema.items ?? {}) as Json, key.replace(/s$/, ""), known, root),
    );
  }
  if (schema.type === "number" || schema.type === "integer")
    return Math.max(Number(schema.minimum ?? 1), 1);
  if (schema.type === "boolean") return true;
  return "x".repeat(Math.max(1, Number(schema.minLength ?? 1)));
}

/** Fills the input with known values by name, and the rest as short as it goes. */
export function inputFor({ inputs }: Procedure, known: Known): unknown {
  if (inputs.length === 0) return undefined;
  const values = inputs.map((schema) => valueOf(schema, "", known, schema));
  return values.length === 1
    ? values[0]
    : (Object.assign({}, ...values) as Json);
}

/** Whether one of its inputs has a field with such a name. */
export const asksFor = ({ inputs }: Procedure, names: readonly string[]) => {
  const text = JSON.stringify(inputs);
  return names.some((name) => text.includes(`"${name}":`));
};

export type Answer =
  | { kind: "GIVEN"; value: unknown }
  | { kind: "REFUSED"; code: string }
  /** The test could not make an input that the procedure accepts. */
  | { kind: "BAD_INPUT"; message: string };

export const plain = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value ?? null, (_key, part: unknown) =>
      typeof part === "bigint"
        ? part.toString()
        : part instanceof Map || part instanceof Set
          ? [...part]
          : part,
    ),
  );

export async function call(
  api: Api,
  { path }: Procedure,
  input: unknown,
): Promise<Answer> {
  let target: unknown = api;
  for (const name of path.split("."))
    target = (target as Record<string, unknown>)[name];
  try {
    const value = await (target as (input: unknown) => Promise<unknown>)(input);
    return { kind: "GIVEN", value: plain(value) };
  } catch (error) {
    const code = error instanceof TRPCError ? error.code : "UNEXPECTED";
    const message = error instanceof Error ? error.message : String(error);
    const isInput =
      error instanceof TRPCError && error.cause instanceof z.ZodError;
    return isInput && code === "BAD_REQUEST"
      ? { kind: "BAD_INPUT", message }
      : { kind: "REFUSED", code: `${code}: ${message.slice(0, 160)}` };
  }
}

/**
 * Whether the third answer differs where the first two agree. Times and other
 * things that change by themselves do not count.
 */
export function hasChanged(
  first: unknown,
  second: unknown,
  after: unknown,
): boolean {
  if (JSON.stringify(second) === JSON.stringify(after)) return false;
  const all = [first, second, after];
  const isTree = (value: unknown) =>
    typeof value === "object" && value !== null;
  if (!all.every(isTree) || new Set(all.map(Array.isArray)).size > 1)
    return JSON.stringify(first) === JSON.stringify(second);
  const [a, b, c] = all as [Json, Json, Json];
  const names = new Set([a, b, c].flatMap((tree) => Object.keys(tree)));
  return [...names].some((name) => hasChanged(a[name], b[name], c[name]));
}
