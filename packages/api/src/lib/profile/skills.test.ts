import { describe, expect, it } from "vitest";

import { skillsOf } from "./skills";

const lines = (count: number, text = "line") =>
  Array.from({ length: count }, (_, n) => `${text} ${n};`).join("\n");

describe("skillsOf", () => {
  it("counts what the student wrote, not what was there", () => {
    const starter = { "/index.html": lines(9), "/index.js": lines(8) };
    expect(skillsOf(starter, starter)).toEqual([]);
    expect(
      skillsOf(
        { ...starter, "/index.js": `${lines(8)}\n${lines(5, "mine")}` },
        starter,
      ),
    ).toEqual(["JavaScript"]);
  });

  it("needs more than a few lines, and comments are none", () => {
    expect(skillsOf({ "/a.css": lines(4) })).toEqual([]);
    expect(skillsOf({ "/a.css": lines(4), "/b.css": lines(1, "b") })).toEqual([
      "CSS",
    ]);
    expect(skillsOf({ "/a.js": lines(9, "// note") })).toEqual([]);
  });

  it("looks into a page that holds everything", () => {
    const page = `<style>\n${lines(6, "p")}\n</style>\n<h1>Hi</h1>\n<script>\n${lines(6, "run")}\n</script>`;
    expect(skillsOf({ "/index.html": page })).toEqual(["CSS", "JavaScript"]);
  });

  it("finds libraries by what is imported", () => {
    const app = `import { useState } from "react";\nimport { Link } from 'react-router-dom';\nimport "./react-redux.css";\n${lines(5)}`;
    expect(skillsOf({ "/App.js": app })).toEqual([
      "JavaScript",
      "React",
      "React Router",
    ]);
    expect(skillsOf({ "/App.tsx": lines(6) })).toEqual(["React", "TypeScript"]);
    const server = `const express = require("express");\nconst db = require('mongoose');\n${lines(5)}`;
    expect(skillsOf({ "/server.js": server })).toEqual([
      "JavaScript",
      "MongoDB",
      "Node.js",
    ]);
  });
});
