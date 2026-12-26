import { describe, expect, it } from "vitest";

import { readList, READY_MADE } from "./index";

const titles = (text: string) => readList(text).map(({ title }) => title);

describe("a pasted list", () => {
  it("has groups, and one item per line", () => {
    const text = `# Processes and threads
Process states
Context switch

## Scheduling ##
  First come, shortest job
#
Without a group`;
    expect(readList(text)).toEqual([
      { title: "Process states", group: "Processes and threads", link: null },
      { title: "Context switch", group: "Processes and threads", link: null },
      { title: "First come, shortest job", group: "Scheduling", link: null },
      { title: "Without a group", group: null, link: null },
    ]);
  });

  it("leaves out bullets and numbers in front, but not in the name", () => {
    expect(
      titles("- One\n* Two\n• Three\n4. Four\n5) Five\n☐ Six\n[x] Seven"),
    ).toEqual(["One", "Two", "Three", "Four", "Five", "Six", "Seven"]);
    expect(titles("3 sum\n2.5 Heat\n1984\n-5 to 5")).toEqual([
      "3 sum",
      "2.5 Heat",
      "1984",
      "-5 to 5",
    ]);
  });

  it("keeps links on their item, however they were written", () => {
    const link = "https://example.test/problems/two-sum/";
    expect(readList(`Two sum ${link}`)).toEqual([
      { title: "Two sum", group: null, link },
    ]);
    expect(readList(`Two sum\t${link}\tEasy`)[0]).toMatchObject({
      title: "Two sum Easy",
      link,
    });
    expect(readList(`1. [Two sum](${link})`)[0]).toMatchObject({
      title: "Two sum",
      link,
    });
    expect(readList(`Two sum (${link})`)[0]).toMatchObject({
      title: "Two sum",
      link,
    });
    expect(readList(link)[0]).toMatchObject({ title: "Two sum", link });
    expect(readList("Read https://a.test/b.pdf.")[0]).toMatchObject({
      title: "Read",
      link: "https://a.test/b.pdf",
    });
  });

  it("is empty without a word", () => {
    expect(readList(" \n#Group\n\n - ")).toEqual([]);
    expect(readList("जाल\nपेड़")).toHaveLength(2);
  });
});

describe("the ready-made trackers", () => {
  it("have a list to finish or something to do each day", () => {
    const keys = READY_MADE.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const { key, kind, items, perDay, unit } of READY_MADE) {
      expect(items.length > 0, key).toBe(kind === "LIST");
      if (kind === "AMOUNT") expect(perDay, key).toBeGreaterThan(0);
      if (kind !== "DAILY") expect(unit, key).toMatch(/s$/);
      const names = items.map(({ title, group }) => `${group} ${title}`);
      expect(new Set(names).size, key).toBe(names.length);
      for (const { title } of items) expect(title.trim(), key).toBe(title);
    }
  });

  it("have as many items as their name says", () => {
    const count = (key: string) =>
      READY_MADE.find((made) => made.key === key)?.items.length;
    expect([count("sql"), count("sketches"), count("books")]).toEqual([
      50, 30, 12,
    ]);
    // The chapters of the school books they follow.
    expect([count("neet-bio"), count("jee-maths")]).toEqual([32, 27]);
    expect([count("maths-10"), count("science-10")]).toEqual([14, 13]);
  });
});
