import type { Signature, ValueType } from "./values";
import { ANSWER_MARK } from "../code-run/judge";
import { partsOf } from "./values";

const TYPES = {
  int: "number",
  long: "number",
  double: "number",
  bool: "boolean",
  string: "string",
} as const;

const typeOf = (type: ValueType) => {
  const { base, depth } = partsOf(type);
  return `${TYPES[base]}${"[]".repeat(depth)}`;
};

export function starter({ name, params, returns }: Signature, body: string) {
  return `/**
${params.map(({ name, type }) => ` * @param {${typeOf(type)}} ${name}\n`).join("")} * @returns {${returns ? typeOf(returns) : "void"}}
 */
function ${name}(${params.map(({ name }) => name).join(", ")}) {
    ${body}
}
`;
}

const READ = {
  int: "Number(word())",
  long: "Number(word())",
  double: "Number(word())",
  bool: 'word() === "1"',
  string: "text(word())",
} as const;

/** The student's file becomes a script of its own, so its lines keep their numbers. */
export function main({ name, params, returns }: Signature, file: string) {
  const read = (type: ValueType) => {
    const { base, depth } = partsOf(type);
    let code: string = READ[base];
    for (let i = 0; i < depth; i++) code = `list(() => ${code})`;
    return code;
  };
  return `const fs = require("fs");
const vm = require("vm");

const words = fs.readFileSync(0, "utf8").split(/\\s+/);
let at = 0;
const word = () => words[at++];
const list = (item) => Array.from({ length: Number(word()) }, item);
const text = (hex) =>
  new TextDecoder().decode(
    Uint8Array.from(hex.slice(1).match(/../g) || [], (byte) => parseInt(byte, 16)),
  );

globalThis.require = require;
vm.runInThisContext(fs.readFileSync("${file}", "utf8"), { filename: "${file}" });
const solve = vm.runInThisContext("${name}");
const args = [${params.map(({ type }) => read(type)).join(", ")}];
const answer = solve(...args);
const shown = JSON.stringify(${returns ? "answer" : "args[0]"});
process.stdout.write("\\x${ANSWER_MARK.charCodeAt(0).toString(16)}" + (shown === undefined ? "null" : shown) + "\\n");
`;
}
