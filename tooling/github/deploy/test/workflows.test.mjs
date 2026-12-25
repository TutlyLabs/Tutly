import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

const root = new URL("../../../../", import.meta.url);

/**
 * `cond && secrets.A || other` evaluates to `other` when A is empty, so a
 * missing secret silently selects something else. Falling back to '' is fine.
 */
export function fallsThrough(text) {
  const expressions = [...text.matchAll(/\$\{\{([\s\S]*?)\}\}/g)].map((match) => match[1]);
  return expressions.filter((expression) =>
    /&&\s*(?:secrets|vars|inputs)\b[^|&]*\|\|(?!\s*''\s*$)/.test(expression),
  );
}

describe("workflow expressions", () => {
  it("recognises the pattern", () => {
    assert.equal(fallsThrough("${{ a == 'x' && secrets.X || secrets.Y }}").length, 1);
    assert.equal(fallsThrough("${{ a && vars.X\n || b && secrets.Y || secrets.Z }}").length, 1);
    assert.equal(fallsThrough("${{ a && vars.X || '' }}").length, 0);
    assert.equal(fallsThrough("${{ a && 'apps/api' || '.' }}").length, 0);
    assert.equal(fallsThrough("${{ secrets.A || secrets.B }}").length, 0);
  });

  const files = [
    ...readdirSync(new URL(".github/workflows/", root)).map((name) => `.github/workflows/${name}`),
    ...readdirSync(new URL("tooling/github/", root), { recursive: true })
      .filter((name) => name.endsWith("action.yml"))
      .map((name) => `tooling/github/${name}`),
  ];
  for (const file of files) {
    it(`${file} never falls through past an empty secret`, () => {
      assert.deepEqual(fallsThrough(readFileSync(new URL(file, root), "utf8")), []);
    });
  }

  it("has its own secret for every service that can be rolled back", () => {
    const text = readFileSync(new URL(".github/workflows/rollback-production.yml", root), "utf8");
    const services = /options: \[(.*)\]/.exec(text)[1].split(", ");
    const lookup = JSON.parse(/fromJSON\('(\{.*?\})'\)\[inputs\.service\]/.exec(text)[1]);
    assert.deepEqual(Object.keys(lookup).sort(), [...services].sort());
    assert.equal(new Set(Object.values(lookup)).size, services.length);
  });
});
