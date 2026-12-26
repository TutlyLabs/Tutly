/** A small reader for XML and tidy HTML. It never loads anything. */
export interface Node {
  /** Without its prefix: `w:p` is "p". Empty for text. */
  name: string;
  attributes: Record<string, string>;
  children: Node[];
  text: string;
}

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  times: "×",
  divide: "÷",
  minus: "−",
  plusmn: "±",
  le: "≤",
  ge: "≥",
  ne: "≠",
  deg: "°",
  micro: "µ",
  pi: "π",
  alpha: "α",
  beta: "β",
  theta: "θ",
  lambda: "λ",
  omega: "ω",
  Omega: "Ω",
  Delta: "Δ",
  sum: "∑",
  infin: "∞",
  radic: "√",
  rarr: "→",
  larr: "←",
  sup2: "²",
  sup3: "³",
  frac12: "½",
  frac14: "¼",
};

export const decodeEntities = (text: string) =>
  text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, name: string) => {
    if (name.startsWith("#")) {
      const code = /^#x/i.test(name)
        ? parseInt(name.slice(2), 16)
        : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    }
    return NAMED[name] ?? all;
  });

/** Tags of HTML that never have an end. */
const ALONE = new Set(["br", "hr", "img", "input", "meta", "link", "col"]);

const TOKEN =
  /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<[?!][^>]*>|<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+|<)/g;
const ATTRIBUTE = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

const localName = (name: string) => name.slice(name.indexOf(":") + 1);

export function readXml(source: string): Node {
  const root: Node = { name: "", attributes: {}, children: [], text: "" };
  const open = [root];
  const top = () => open[open.length - 1]!;
  const addText = (text: string) =>
    top().children.push({ name: "", attributes: {}, children: [], text });

  for (const [all, cdata, end, tag, attributes, alone, text] of source.matchAll(
    TOKEN,
  )) {
    if (cdata !== undefined) addText(cdata);
    else if (text !== undefined) addText(decodeEntities(text));
    else if (!tag || all.startsWith("<!") || all.startsWith("<?")) continue;
    else if (end) {
      const at = open.map(({ name }) => name).lastIndexOf(localName(tag));
      // An end without a beginning is ignored, a missing end is assumed.
      if (at > 0) open.length = at;
    } else {
      const node: Node = {
        name: localName(tag),
        attributes: Object.fromEntries(
          [...(attributes ?? "").matchAll(ATTRIBUTE)].map((found) => [
            localName(found[1]!),
            decodeEntities(found[2] ?? found[3] ?? ""),
          ]),
        ),
        children: [],
        text: "",
      };
      top().children.push(node);
      if (!alone && !ALONE.has(node.name.toLowerCase())) open.push(node);
    }
  }
  return root;
}

export const child = (node: Node | undefined, name: string) =>
  node?.children.find((item) => item.name === name);

export const childrenOf = (node: Node | undefined, name: string) =>
  node?.children.filter((item) => item.name === name) ?? [];

export const textOf = (node: Node | undefined): string =>
  node ? node.text + node.children.map(textOf).join("") : "";
