// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  resolve(__dirname, "../../../../packages/ui/src/look.css"),
  "utf8",
);

function block(selector: string) {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`No block for ${selector}`);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...body.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [
      m[1]!,
      m[2]!.trim(),
    ]),
  );
}

const today = block(":root");
const dark = block(".dark");
const next = block(':root[data-look="new"]');
const nextDark = block(':root[data-look="new"].dark');
const themes = {
  light: { ...today, ...next },
  dark: { ...today, ...dark, ...next, ...nextDark },
};

function hex(tokens: Record<string, string>, name: string): string {
  const value = tokens[name];
  if (!value) throw new Error(`No token ${name}`);
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  return ref ? hex(tokens, ref[1]!) : value;
}

function luminance(color: string) {
  const full = color.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
  if (!/^#[0-9a-f]{6}$/i.test(full)) throw new Error(`Not a colour: ${color}`);
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const PAIRS: [text: string, surface: string][] = [
  ["--foreground", "--background"],
  ["--foreground", "--panel"],
  ["--foreground", "--soft"],
  ["--foreground", "--track"],
  ["--muted-foreground", "--background"],
  ["--muted-foreground", "--panel"],
  ["--muted-foreground", "--soft"],
  ["--muted-foreground", "--you"],
  ["--muted-foreground", "--track"],
  ["--muted-foreground", "--popover"],
  ["--nav", "--background"],
  ["--primary-foreground", "--primary"],
  ["--accent-foreground", "--accent"],
  ["--on-progress", "--progress"],
  ["--you-ink", "--you"],
  ["--danger", "--background"],
  ["--danger", "--soft"],
  ["--danger", "--track"],
  ["--danger", "--popover"],
  ["--success", "--background"],
  ["--success", "--panel"],
  ["--success", "--soft"],
  ["--success", "--track"],
  ["--on-stage", "--stage"],
  ["--on-stage-muted", "--stage"],
];

describe.each(Object.entries(themes))("new look, %s", (_, tokens) => {
  it.each(PAIRS)("%s on %s reads at 4.5 to 1", (text, surface) => {
    expect(contrast(hex(tokens, text), hex(tokens, surface))).toBeGreaterThan(
      4.5,
    );
  });
  it("keeps white readable on filled red", () => {
    const fill = hex(
      { ...tokens, "--destructive-fill": tokens["--destructive-fill"]! },
      "--destructive-fill",
    );
    expect(contrast("#ffffff", fill)).toBeGreaterThan(4.5);
    expect(contrast("#ffffff", hex(tokens, "--live"))).toBeGreaterThan(4.5);
  });
});
