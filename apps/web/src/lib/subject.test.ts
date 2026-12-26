import {
  Binary,
  BookOpen,
  Calculator,
  ChartScatter,
  CodeXml,
  Database,
} from "lucide-react";
import { describe, expect, it } from "vitest";

import { subjectOf } from "./subject";

describe("subjectOf", () => {
  it.each([
    ["Full Stack Web Development (MERN)", CodeXml, "react"],
    ["DSA with Java", Binary, "java"],
    ["JavaScript for beginners", CodeXml, "javascript"],
    ["HTML-CSS-JS (Batch-1) 2025-26", CodeXml, "javascript"],
    ["Web Development with Next JS", CodeXml, "nextjs"],
    ["Python Foundations", ChartScatter, "python"],
    ["Database Management Systems", Database, undefined],
    ["Relational Databases and MySQL", Database, "mysql"],
    ["Programming in C", BookOpen, "c"],
    ["Placement training: aptitude", Calculator, undefined],
    ["Environmental Studies, spring 2027", BookOpen, undefined],
    ["Research methods", BookOpen, undefined],
  ])("%s", (title, icon, logo) => {
    expect(subjectOf(title).icon).toBe(icon);
    expect(subjectOf(title).logo).toBe(logo);
  });
});
