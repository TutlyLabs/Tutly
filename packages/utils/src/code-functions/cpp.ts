import type { Signature, ValueType } from "./values";
import { ANSWER_MARK } from "../code-run/judge";
import { partsOf } from "./values";

const TYPES = {
  int: "int",
  long: "long long",
  double: "double",
  bool: "bool",
  string: "string",
} as const;

const typeOf = (type: ValueType) => {
  const { base, depth } = partsOf(type);
  return `${"vector<".repeat(depth)}${TYPES[base]}${">".repeat(depth)}`;
};

export function starter({ name, params, returns }: Signature, body: string) {
  const list = params.map(
    ({ name, type }) =>
      `${typeOf(type)}${partsOf(type).depth > 0 ? "&" : ""} ${name}`,
  );
  return `${returns ? typeOf(returns) : "void"} ${name}(${list.join(", ")}) {
    ${body}
}
`;
}

const HEADERS =
  "algorithm array bitset cctype climits cmath cstdint cstdio cstdlib cstring deque functional iomanip iostream iterator limits list map numeric queue set sstream stack string tuple unordered_map unordered_set utility vector";

const HELPERS = String.raw`
namespace tutly {
string word() {
    int c = getchar();
    while (c == ' ' || c == '\n') c = getchar();
    string text;
    for (; c != EOF && c != ' ' && c != '\n'; c = getchar()) text += (char)c;
    return text;
}
void read(int& v) { v = stoi(word()); }
void read(long long& v) { v = stoll(word()); }
void read(double& v) { v = strtod(word().c_str(), nullptr); }
void read(bool& v) { v = word() == "1"; }
void read(string& v) {
    string hex = word();
    v.clear();
    for (size_t i = 1; i + 1 < hex.size(); i += 2) v += (char)stoi(hex.substr(i, 2), nullptr, 16);
}
template <class T> void read(vector<T>& v) {
    int size = stoi(word());
    v.reserve(size);
    for (int i = 0; i < size; i++) {
        T item;
        read(item);
        v.push_back(item);
    }
}

void print(int v) { printf("%d", v); }
void print(long long v) { printf("%lld", v); }
void print(bool v) { printf(v ? "true" : "false"); }
void print(double v) {
    char text[40];
    for (int digits = 1; digits <= 17; digits++) {
        snprintf(text, sizeof text, "%.*g", digits, v);
        if (strtod(text, nullptr) == v) break;
    }
    printf("%s", text);
}
void print(const string& v) {
    putchar('"');
    for (unsigned char c : v) {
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
template <class T> void print(const vector<T>& v) {
    putchar('[');
    for (size_t i = 0; i < v.size(); i++) {
        if (i) putchar(',');
        print((T)v[i]);
    }
    putchar(']');
}
}
`;

export function main({ name, params, returns }: Signature, file: string) {
  const args = params.map((_, index) => `a${index}`);
  return `${HEADERS.split(" ")
    .map((header) => `#include <${header}>`)
    .join("\n")}
using namespace std;
${HELPERS}
#include "${file}"

int main() {
${params.map(({ type }, index) => `    ${typeOf(type)} a${index}; tutly::read(a${index});`).join("\n")}
    ${returns ? `${typeOf(returns)} answer = ` : ""}::${name}(${args.join(", ")});
    cout.flush();
    printf("\\x${ANSWER_MARK.charCodeAt(0).toString(16)}");
    tutly::print(${returns ? "answer" : "a0"});
    printf("\\n");
    return 0;
}
`;
}
