import type { Signature, ValueType } from "./values";
import { ANSWER_MARK } from "../code-run/judge";
import { partsOf } from "./values";

const TYPES = {
  int: "int",
  long: "int",
  double: "float64",
  bool: "bool",
  string: "string",
} as const;

const typeOf = (type: ValueType) => {
  const { base, depth } = partsOf(type);
  return `${"[]".repeat(depth)}${TYPES[base]}`;
};

export function starter({ name, params, returns }: Signature, body: string) {
  const list = params.map(({ name, type }) => `${name} ${typeOf(type)}`);
  return `package main

func ${name}(${list.join(", ")}) ${returns ? `${typeOf(returns)} ` : ""}{
    ${body}
}
`;
}

const HELPERS = String.raw`
var tutlyWords []string

func tutlyWord() string {
	word := tutlyWords[0]
	tutlyWords = tutlyWords[1:]
	return word
}

func tutlyRead(target reflect.Value) {
	switch target.Kind() {
	case reflect.Int:
		v, _ := strconv.Atoi(tutlyWord())
		target.SetInt(int64(v))
	case reflect.Float64:
		v, _ := strconv.ParseFloat(tutlyWord(), 64)
		target.SetFloat(v)
	case reflect.Bool:
		target.SetBool(tutlyWord() == "1")
	case reflect.String:
		v, _ := hex.DecodeString(tutlyWord()[1:])
		target.SetString(string(v))
	case reflect.Slice:
		size, _ := strconv.Atoi(tutlyWord())
		target.Set(reflect.MakeSlice(target.Type(), size, size))
		for i := 0; i < size; i++ {
			tutlyRead(target.Index(i))
		}
	}
}

func tutlyText(v string) string {
	var out strings.Builder
	out.WriteByte('"')
	for i := 0; i < len(v); i++ {
		switch c := v[i]; {
		case c == '"' || c == '\\':
			out.WriteByte('\\')
			out.WriteByte(c)
		case c == '\n':
			out.WriteString("\\n")
		case c == '\t':
			out.WriteString("\\t")
		case c == '\r':
			out.WriteString("\\r")
		case c == '\b':
			out.WriteString("\\b")
		case c == '\f':
			out.WriteString("\\f")
		case c < 32:
			fmt.Fprintf(&out, "\\u%04x", c)
		default:
			out.WriteByte(c)
		}
	}
	out.WriteByte('"')
	return out.String()
}

func tutlyShow(v reflect.Value) string {
	switch v.Kind() {
	case reflect.Float64:
		return strconv.FormatFloat(v.Float(), 'g', -1, 64)
	case reflect.String:
		return tutlyText(v.String())
	case reflect.Slice:
		items := make([]string, v.Len())
		for i := range items {
			items[i] = tutlyShow(v.Index(i))
		}
		return "[" + strings.Join(items, ",") + "]"
	}
	return fmt.Sprint(v.Interface())
}
`;

export function main({ name, params, returns }: Signature) {
  const args = params.map((_, index) => `a${index}`).join(", ");
  return `package main

import (
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"reflect"
	"strconv"
	"strings"
)
${HELPERS}
func main() {
	input, _ := io.ReadAll(os.Stdin)
	tutlyWords = strings.Fields(string(input))
${params
  .map(
    ({ type }, index) => `	var a${index} ${typeOf(type)}
	tutlyRead(reflect.ValueOf(&a${index}).Elem())`,
  )
  .join("\n")}
	${returns ? "answer := " : ""}${name}(${args})
	fmt.Print("\\x${ANSWER_MARK.charCodeAt(0).toString(16)}" + tutlyShow(reflect.ValueOf(${returns ? "answer" : "a0"})) + "\\n")
}
`;
}
