import type { Signature, ValueType } from "./values";
import { ANSWER_MARK } from "../code-run/judge";
import { partsOf } from "./values";

const TYPES = {
  int: "int",
  long: "int",
  double: "float",
  bool: "bool",
  string: "str",
} as const;

const typeOf = (type: ValueType) => {
  const { base, depth } = partsOf(type);
  return `${"list[".repeat(depth)}${TYPES[base]}${"]".repeat(depth)}`;
};

export function starter({ name, params, returns }: Signature, body: string) {
  const list = params.map(({ name, type }) => `${name}: ${typeOf(type)}`);
  return `def ${name}(${list.join(", ")}) -> ${returns ? typeOf(returns) : "None"}:
    ${body || "pass"}
`;
}

const READ = {
  int: "int(next(words))",
  long: "int(next(words))",
  double: "float(next(words))",
  bool: 'next(words) == "1"',
  string: "bytes.fromhex(next(words)[1:]).decode()",
} as const;

export function main({ name, params, returns }: Signature) {
  const read = (type: ValueType) => {
    const { base, depth } = partsOf(type);
    let code: string = READ[base];
    for (let i = 0; i < depth; i++)
      code = `[${code} for _ in range(int(next(words)))]`;
    return code;
  };
  return `import json
import sys

sys.setrecursionlimit(20000)
words = iter(sys.stdin.read().split())
import solution

args = [${params.map(({ type }) => read(type)).join(", ")}]
answer = solution.${name}(*args)
answer = ${returns ? "answer" : "args[0]"}
sys.stdout.write("\\x${ANSWER_MARK.charCodeAt(0).toString(16)}" + json.dumps(answer, ensure_ascii=False, separators=(",", ":")) + "\\n")
`;
}
