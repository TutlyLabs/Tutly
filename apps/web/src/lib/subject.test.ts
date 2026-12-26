import {
  Binary,
  BookOpen,
  Calculator,
  ChartScatter,
  CodeXml,
  Database,
} from "lucide-react";
import { describe, expect, it } from "vitest";

import { isAboutCode, logoImage, subjectOf } from "./subject";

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
    ["Environmental Studies", BookOpen, undefined],
    ["Research methods", BookOpen, undefined],
  ])("%s", (title, icon, logo) => {
    expect(subjectOf(title).icon).toBe(icon);
    expect(subjectOf(title).logo).toBe(logo);
  });
});

it("prefers the mark that staff chose, and ignores other pictures", () => {
  const title = "HTML-CSS-JS 2026";
  expect(subjectOf(title, logoImage("html5")).logo).toBe("html5");
  expect(subjectOf(title, "https://example.test/a.png").logo).toBe(
    "javascript",
  );
});

it("knows which courses are about code", () => {
  const titles = [
    "HTML-CSS-JS (Batch-1)",
    "Data Structures",
    "Programming basics",
    "Spoken English",
    "Placement training: aptitude",
    "Biology, class 12",
  ];
  expect(titles.map(isAboutCode)).toEqual([
    true,
    true,
    true,
    false,
    false,
    false,
  ]);
});
