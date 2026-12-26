import type { Signature, ValueType } from "./values";
import { ANSWER_MARK } from "../code-run/judge";
import { answerType, partsOf } from "./values";

const TYPES = {
  int: "int",
  long: "long long",
  double: "double",
  bool: "bool",
  string: "char*",
} as const;

const typeOf = (type: ValueType) => {
  const { base, depth } = partsOf(type);
  return `${TYPES[base]}${"*".repeat(depth)}`;
};

export function starter(signature: Signature, body: string) {
  const { name, params, returns } = signature;
  const list = params.flatMap((param) => {
    const { depth } = partsOf(param.type);
    return [
      `${typeOf(param.type)} ${param.name}`,
      ...(depth > 0 ? [`int ${param.name}Size`] : []),
      ...(depth > 1 ? [`int* ${param.name}ColSize`] : []),
    ];
  });
  const { depth } = partsOf(returns ?? "int");
  if (depth > 0) list.push("int* returnSize");
  if (depth > 1) list.push("int** returnColumnSizes");
  const note =
    depth === 0
      ? ""
      : depth === 1
        ? "// Set *returnSize to the length of the list you return.\n"
        : "// Set *returnSize to the number of rows and *returnColumnSizes to their lengths.\n";
  return `${note}${returns ? typeOf(returns) : "void"} ${name}(${list.join(", ") || "void"}) {
    ${body}
}
`;
}

const HELPERS = String.raw`
static char *tutly_at;

static void tutly_load(void) {
    size_t size = 0, room = 1 << 16, got;
    char *text = malloc(room + 1);
    while ((got = fread(text + size, 1, room - size, stdin)) > 0) {
        size += got;
        if (size == room) text = realloc(text, (room *= 2) + 1);
    }
    text[size] = 0;
    tutly_at = text;
}

static char *tutly_word(void) {
    while (*tutly_at == ' ' || *tutly_at == '\n') tutly_at++;
    char *start = tutly_at;
    while (*tutly_at && *tutly_at != ' ' && *tutly_at != '\n') tutly_at++;
    if (*tutly_at) *tutly_at++ = 0;
    return start;
}

static int tutly_read_int(void) { return (int)strtol(tutly_word(), 0, 10); }
static long long tutly_read_long(void) { return strtoll(tutly_word(), 0, 10); }
static double tutly_read_double(void) { return strtod(tutly_word(), 0); }
static bool tutly_read_bool(void) { return *tutly_word() == '1'; }

static int tutly_digit(char c) { return c <= '9' ? c - '0' : c - 'a' + 10; }

static char *tutly_read_string(void) {
    char *hex = tutly_word() + 1;
    size_t size = strlen(hex) / 2;
    char *text = malloc(size + 1);
    for (size_t i = 0; i < size; i++)
        text[i] = (char)(tutly_digit(hex[2 * i]) * 16 + tutly_digit(hex[2 * i + 1]));
    text[size] = 0;
    return text;
}

static void tutly_print_int(int v) { printf("%d", v); }
static void tutly_print_long(long long v) { printf("%lld", v); }
static void tutly_print_bool(bool v) { printf(v ? "true" : "false"); }

static void tutly_print_double(double v) {
    char text[40];
    for (int digits = 1; digits <= 17; digits++) {
        snprintf(text, sizeof text, "%.*g", digits, v);
        if (strtod(text, 0) == v) break;
    }
    printf("%s", text);
}

static void tutly_print_string(const char *v) {
    if (!v) { printf("null"); return; }
    putchar('"');
    for (; *v; v++) {
        unsigned char c = (unsigned char)*v;
        if (c == '"' || c == '\\') printf("\\%c", c);
        else if (c == '\n') printf("\\n");
        else if (c == '\t') printf("\\t");
        else if (c == '\r') printf("\\r");
        else if (c == '\b') printf("\\b");
        else if (c == '\f') printf("\\f");
        else if (c < 32) printf("\\u%04x", c);
        else putchar(c);
    }
    putchar('"');
}
`;

function read(type: ValueType, name: string) {
  const { base, depth } = partsOf(type);
  const one = `tutly_read_${base}()`;
  const item = TYPES[base];
  if (depth === 0) return `    ${item} ${name} = ${one};`;
  if (depth === 1)
    return `    int ${name}Size = tutly_read_int();
    ${item} *${name} = malloc((${name}Size + 1) * sizeof *${name});
    for (int i = 0; i < ${name}Size; i++) ${name}[i] = ${one};`;
  return `    int ${name}Size = tutly_read_int();
    ${item} **${name} = malloc((${name}Size + 1) * sizeof *${name});
    int *${name}ColSize = malloc((${name}Size + 1) * sizeof(int));
    for (int i = 0; i < ${name}Size; i++) {
        ${name}ColSize[i] = tutly_read_int();
        ${name}[i] = malloc((${name}ColSize[i] + 1) * sizeof **${name});
        for (int j = 0; j < ${name}ColSize[i]; j++) ${name}[i][j] = ${one};
    }`;
}

function print(type: ValueType, name: string, size: string, cols: string) {
  const { base, depth } = partsOf(type);
  const one = `tutly_print_${base}`;
  if (depth === 0) return `    ${one}(${name});`;
  if (depth === 1)
    return `    printf("[");
    for (int i = 0; i < ${size}; i++) {
        if (i) printf(",");
        ${one}(${name}[i]);
    }
    printf("]");`;
  return `    printf("[");
    for (int i = 0; i < ${size}; i++) {
        printf(i ? ",[" : "[");
        for (int j = 0; j < ${cols}[i]; j++) {
            if (j) printf(",");
            ${one}(${name}[i][j]);
        }
        printf("]");
    }
    printf("]");`;
}

export function main(signature: Signature, file: string) {
  const { name, params, returns } = signature;
  const { depth } = partsOf(returns ?? "int");
  const call = params.flatMap(({ type }, index) => {
    const { depth } = partsOf(type);
    return [
      `a${index}`,
      ...(depth > 0 ? [`a${index}Size`] : []),
      ...(depth > 1 ? [`a${index}ColSize`] : []),
    ];
  });
  if (depth > 0) call.push("&answerSize");
  if (depth > 1) call.push("&answerColSize");
  return `#include <ctype.h>
#include <limits.h>
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
${HELPERS}
#include "${file}"

int main(void) {
    tutly_load();
${params.map(({ type }, index) => read(type, `a${index}`)).join("\n")}
    int answerSize = 0;
    int *answerColSize = 0;
    (void)answerSize;
    (void)answerColSize;
    ${returns ? `${typeOf(returns)} answer = ` : ""}${name}(${call.join(", ")});
    printf("\\x${ANSWER_MARK.charCodeAt(0).toString(16)}");
${
  returns
    ? print(answerType(signature), "answer", "answerSize", "answerColSize")
    : print(answerType(signature), "a0", "a0Size", "a0ColSize")
}
    printf("\\n");
    return 0;
}
`;
}
