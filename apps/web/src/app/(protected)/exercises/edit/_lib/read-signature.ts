import {
  isUsableName,
  type Signature,
  type ValueType,
} from "@tutly/utils/code-functions";
import type { Language } from "@tutly/utils/code-run";

const BASES: Record<string, string> = {
  int: "int",
  integer: "int",
  long: "long",
  "long long": "long",
  int64: "long",
  float: "double",
  float64: "double",
  double: "double",
  bool: "bool",
  boolean: "bool",
  str: "string",
  string: "string",
};

/** `list[int]`, `vector<vector<int>>&`, `String[]` or `[][]string`. */
function typeFrom(text: string): ValueType | null {
  let rest = text
    .replace(/\b(?:const|final|std::)\b\s*/g, "")
    .replace(/std::/g, "")
    .replace(/&/g, "")
    .trim();
  let depth = 0;
  for (;;) {
    const inner =
      /^(?:list|vector)\s*[[<](.*)[\]>]$/i.exec(rest)?.[1] ??
      /^\[\](.*)$/.exec(rest)?.[1] ??
      /^(.*)\[\]$/.exec(rest)?.[1];
    if (inner === undefined) break;
    rest = inner.trim();
    depth++;
  }
  const base = BASES[rest.toLowerCase()];
  return base && depth <= 2
    ? (`${base}${"[]".repeat(depth)}` as ValueType)
    : null;
}

/** Commas inside brackets do not separate parameters. */
function splitParams(text: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const letter of text) {
    if ("[<(".includes(letter)) depth++;
    if ("]>)".includes(letter)) depth--;
    if (letter === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += letter;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

type Found = {
  name: string;
  params: { name: string; type: string }[];
  returns: string;
};

const beforeName = (part: string) => {
  const match = /^(.*?)([A-Za-z_]\w*)$/.exec(part);
  return { type: match?.[1]?.trim() ?? "", name: match?.[2] ?? "" };
};

const FINDERS: Partial<Record<Language, (code: string) => Found | null>> = {
  python: (code) => {
    const match = /^def\s+(\w+)\s*\(([^)]*)\)\s*(?:->\s*([^:]+))?:/m.exec(code);
    return (
      match && {
        name: match[1]!,
        returns: match[3]?.trim() ?? "",
        params: splitParams(match[2]!).map((part) => {
          const [name = "", type = ""] = part.split(/:(.*)/s);
          return { name: name.trim(), type: type.replace(/=.*$/, "").trim() };
        }),
      }
    );
  },
  java: (code) => {
    const match =
      /(?:public|private|protected)?\s*(?:static\s+)?([\w<>[\]]+)\s+(?!main\b)(\w+)\s*\(([^)]*)\)\s*\{/.exec(
        code,
      );
    return (
      match && {
        name: match[2]!,
        returns: match[1]!,
        params: splitParams(match[3]!).map(beforeName),
      }
    );
  },
  cpp: (code) => {
    const match =
      /^\s*((?:[\w:]+(?:<[^(){};]*>)?\s*&?\s+)+?)(?!main\b)(\w+)\s*\(([^)]*)\)\s*\{/m.exec(
        code,
      );
    return (
      match && {
        name: match[2]!,
        returns: match[1]!.trim(),
        params: splitParams(match[3]!).map(beforeName),
      }
    );
  },
  go: (code) => {
    const match = /^func\s+(?!main\b)(\w+)\s*\(([^)]*)\)\s*([^{]*)\{/m.exec(
      code,
    );
    if (!match) return null;
    const parts = splitParams(match[2]!).map((part) => part.split(/\s+(.*)/s));
    // "a, b int": a name without a type has the type of the next one.
    const params = parts.map(([name = ""], index) => ({
      name,
      type:
        parts
          .slice(index)
          .find(([, type]) => type?.trim())?.[1]
          ?.trim() ?? "",
    }));
    return { name: match[1]!, returns: match[3]!.trim(), params };
  },
};

/** The function a teacher wrote, so that nobody has to describe it again. */
export function readSignature(
  language: Language,
  code: string,
): Signature | null {
  const found = FINDERS[language]?.(code);
  if (!found || !isUsableName(found.name) || found.params.length === 0)
    return null;
  const params = found.params.map(({ name, type }) => ({
    name,
    type: typeFrom(type),
  }));
  const isNothing = /^(?:void|none|)$/i.test(found.returns);
  const returns = isNothing ? null : typeFrom(found.returns);
  if (params.some(({ type }) => !type) || (!isNothing && !returns)) return null;
  return {
    name: found.name,
    params: params as Signature["params"],
    returns,
  };
}
