import { describe, expect, it } from "vitest";

import { subjectOf } from "./subject";

describe("subjectOf", () => {
  it.each([
    ["Full Stack Web Development (MERN)", "web", "react"],
    ["DSA with Java", "dsa", "java"],
    ["JavaScript for beginners", "web", "javascript"],
    ["Python Foundations", "python", "python"],
    ["Database Management Systems", "db", undefined],
    ["Relational Databases and MySQL", "db", "mysql"],
    ["Programming in C", "general", "c"],
    ["Placement training: aptitude", "aptitude", undefined],
    ["Environmental Studies", "general", undefined],
    ["Research methods", "general", undefined],
  ])("%s", (title, topic, logo) => {
    expect(subjectOf(title)).toMatchObject({ topic });
    expect(subjectOf(title).logo).toBe(logo);
  });
});
