import { existsSync } from "node:fs";
import path from "node:path";
import {
  Binary,
  BookOpen,
  BriefcaseBusiness,
  Calculator,
  ChartScatter,
  CodeXml,
  Database,
  FlaskConical,
  Globe,
  Languages,
  Music,
  Palette,
  Scale,
  School,
  Sigma,
  Stethoscope,
} from "lucide-react";
import { describe, expect, it } from "vitest";

import { logoImage, marksFor, subjectOf } from "./subject";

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
    ["Programming in C", CodeXml, "c"],
    ["Placement training: aptitude", Calculator, undefined],
    ["Environmental Studies, spring 2027", BookOpen, undefined],
    ["Research methods", BookOpen, undefined],
    ["Computer Science", CodeXml, undefined],
    ["Spoken English 2026", Languages, undefined],
    ["Business English", Languages, undefined],
    ["Engineering Mathematics II", Sigma, undefined],
    ["Applied Physics", FlaskConical, undefined],
    ["Social Science", Globe, undefined],
    ["Modern Indian history", Globe, undefined],
    ["Geography, class 9", Globe, undefined],
    ["Fundamentals of Nursing", Stethoscope, undefined],
    ["Anatomy for nurses", Stethoscope, undefined],
    ["Community health", Stethoscope, undefined],
    ["Constitutional Law", Scale, undefined],
    ["Guitar for beginners", Music, undefined],
    ["Graphic Design", Palette, undefined],
    ["Web Design", CodeXml, undefined],
    ["Marketing Management", BriefcaseBusiness, undefined],
    ["Grade 8, all subjects", School, undefined],
    ["Grade 8 Maths", Sigma, undefined],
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

it("shows a chosen subject also where the title names a technology", () => {
  const image = "/figures/subjects/music.svg";
  expect(subjectOf("Music with Python", image)).toEqual({ icon: Music, image });
});

it("offers the likely marks first, each with a file of its own", () => {
  const [code, other] = ["React 2026", "Spoken English"].map(marksFor);
  expect(code![0]!.name).toBe("JavaScript");
  expect(other![0]!.name).toBe("Language");
  expect(code).toHaveLength(other!.length);
  const folder = path.resolve(import.meta.dirname, "../../public");
  for (const { image } of other!) {
    expect(existsSync(path.join(folder, image)), image).toBe(true);
    // What is stored is what comes back.
    expect(subjectOf("Anything", image).image).toBe(image);
  }
});
