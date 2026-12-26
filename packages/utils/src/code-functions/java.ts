import type { Signature, ValueType } from "./values";
import { ANSWER_MARK } from "../code-run/judge";
import { partsOf } from "./values";

const TYPES = {
  int: "int",
  long: "long",
  double: "double",
  bool: "boolean",
  string: "String",
} as const;

const typeOf = (type: ValueType) => {
  const { base, depth } = partsOf(type);
  return `${TYPES[base]}${"[]".repeat(depth)}`;
};

export function starter({ name, params, returns }: Signature, body: string) {
  const list = params.map(({ name, type }) => `${typeOf(type)} ${name}`);
  return `import java.util.*;

class Solution {
    public ${returns ? typeOf(returns) : "void"} ${name}(${list.join(", ")}) {
        ${body}
    }
}
`;
}

const HELPERS = String.raw`
    static final java.io.InputStream in = new java.io.BufferedInputStream(System.in, 1 << 16);
    static final StringBuilder out = new StringBuilder();

    static String word() throws java.io.IOException {
        int c = in.read();
        while (c == ' ' || c == '\n') c = in.read();
        StringBuilder text = new StringBuilder();
        for (; c != -1 && c != ' ' && c != '\n'; c = in.read()) text.append((char) c);
        return text.toString();
    }

    static int readInt() throws java.io.IOException { return Integer.parseInt(word()); }
    static long readLong() throws java.io.IOException { return Long.parseLong(word()); }
    static double readDouble() throws java.io.IOException { return Double.parseDouble(word()); }
    static boolean readBoolean() throws java.io.IOException { return word().equals("1"); }

    static String readString() throws java.io.IOException {
        String hex = word();
        byte[] bytes = new byte[hex.length() / 2];
        for (int i = 0; i < bytes.length; i++)
            bytes[i] = (byte) Integer.parseInt(hex.substring(2 * i + 1, 2 * i + 3), 16);
        return new String(bytes, java.nio.charset.StandardCharsets.UTF_8);
    }

    static void print(Object value) {
        if (value instanceof String) { printText((String) value); return; }
        if (value == null || !value.getClass().isArray()) { out.append(value); return; }
        out.append('[');
        int size = java.lang.reflect.Array.getLength(value);
        for (int i = 0; i < size; i++) {
            if (i > 0) out.append(',');
            print(java.lang.reflect.Array.get(value, i));
        }
        out.append(']');
    }

    static void printText(String text) {
        out.append('"');
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '"' || c == '\\') out.append('\\').append(c);
            else if (c == '\n') out.append("\\n");
            else if (c == '\t') out.append("\\t");
            else if (c == '\r') out.append("\\r");
            else if (c == '\b') out.append("\\b");
            else if (c == '\f') out.append("\\f");
            else if (c < 32) out.append(String.format("\\u%04x", (int) c));
            else out.append(c);
        }
        out.append('"');
    }
`;

function read(type: ValueType, name: string) {
  const { base, depth } = partsOf(type);
  const item = TYPES[base];
  const one = `read${item[0]!.toUpperCase()}${item.slice(1)}()`;
  if (depth === 0) return `        ${item} ${name} = ${one};`;
  if (depth === 1)
    return `        ${item}[] ${name} = new ${item}[readInt()];
        for (int i = 0; i < ${name}.length; i++) ${name}[i] = ${one};`;
  return `        ${item}[][] ${name} = new ${item}[readInt()][];
        for (int i = 0; i < ${name}.length; i++) {
            ${name}[i] = new ${item}[readInt()];
            for (int j = 0; j < ${name}[i].length; j++) ${name}[i][j] = ${one};
        }`;
}

export function main({ name, params, returns }: Signature) {
  const args = params.map((_, index) => `a${index}`).join(", ");
  return `public class Main {${HELPERS}
    public static void main(String[] args) throws Exception {
${params.map(({ type }, index) => read(type, `a${index}`)).join("\n")}
        ${returns ? "Object answer = " : ""}new Solution().${name}(${args});
        System.out.flush();
        out.append((char) ${ANSWER_MARK.charCodeAt(0)});
        print(${returns ? "answer" : "a0"});
        out.append('\\n');
        System.out.write(out.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
        System.out.flush();
    }
}
`;
}
