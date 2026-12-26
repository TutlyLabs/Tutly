import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

import { splitStatements, SQL_FUNCTIONS, withoutRows } from ".";

const db = new DatabaseSync(":memory:");
for (const { name, size, run } of SQL_FUNCTIONS)
  db.function(name, { varargs: size < 0 }, run as () => null);

const read = (expression: string) =>
  Object.values(db.prepare(`SELECT ${expression} AS v`).get()!)[0];

describe("functions that SQLite does not have", () => {
  it.each<[string, unknown]>([
    ["YEAR('2026-12-26')", 2026],
    ["MONTHNAME('2026-02-03')", "February"],
    ["DAYNAME('2026-12-26 10:00:00')", "Saturday"],
    ["DAYOFWEEK('2026-12-27')", 1],
    ["WEEKDAY('2026-12-27')", 6],
    ["HOUR('2026-12-26 17:05:09')", 17],
    ["LAST_DAY('2028-02-10')", "2028-02-29"],
    ["YEAR('not a date')", null],
    ["YEAR('2026-02-30')", null],
    ["DATEDIFF('2027-01-01', '2026-12-26')", 6],
    ["DATEDIFF('2026-12-26 23:59:00', '2026-12-26 00:01:00')", 0],
    [
      "DATE_FORMAT('2026-12-26 17:05:00', '%d-%m-%Y %h:%i %p')",
      "26-12-2026 05:05 PM",
    ],
    ["DATE_FORMAT('2026-12-06', '%e %M, %a %%')", "6 December, Sun %"],
    ["CONCAT('A', '-', 7)", "A-7"],
    ["CONCAT('A', NULL)", null],
    ["LEFT('Hyderabad', 5)", "Hyder"],
    ["RIGHT('Hyderabad', 3)", "bad"],
    ["RIGHT('Hyderabad', 0)", ""],
    ["MID('Hyderabad', 2, 3)", "yde"],
    ["LPAD(7, 3, '0')", "007"],
    ["RPAD('ab', 5, 'xy')", "abxyx"],
    ["LPAD('abcdef', 3, '0')", "abc"],
    ["REPEAT('ab', 3)", "ababab"],
    ["REPEAT('ab', 1000000)", null],
    ["REVERSE('नमa')", "aमन"],
    ["UCASE('abc')", "ABC"],
    ["CHAR_LENGTH('नम')", 2],
    ["LOCATE('RA', 'Hyderabad')", 5],
    ["SUBSTRING_INDEX('a.b.c', '.', 2)", "a.b"],
    ["SUBSTRING_INDEX('a.b.c', '.', -1)", "c"],
    ["IF(5 > 3, 'yes', 'no')", "yes"],
    ["IF(NULL, 'yes', 'no')", "no"],
    ["NVL(NULL, 0)", 0],
    ["NVL2(NULL, 1, 2)", 2],
    ["GREATEST(3, 11, 7)", 11],
    ["LEAST('b', 'a')", "a"],
    ["LEAST(1, NULL)", null],
    ["TRUNCATE(4.35, 2)", 4.35],
    ["TRUNCATE(-1.999, 1)", -1.9],
    // Built in, but only because the text sits on them.
    ["IFNULL(NULL, 'x')", "x"],
    ["MOD(7, 3)", 1],
  ])("%s", (expression, expected) => {
    expect(read(expression)).toEqual(expected);
  });

  it("knows the time in India", () => {
    expect(read("NOW()")).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
    expect(read("CURDATE() = DATE(NOW())")).toBe(1);
  });

  it("leaves joins with LEFT and RIGHT alone", () => {
    db.exec("CREATE TABLE a (x); CREATE TABLE b (x); INSERT INTO a VALUES (1)");
    expect(
      db.prepare("SELECT a.x, b.x AS y FROM a LEFT JOIN b ON a.x = b.x").all(),
    ).toHaveLength(1);
  });
});

describe("splitting a script", () => {
  const texts = (sql: string) => splitStatements(sql).map(({ text }) => text);

  it("ends a statement only at a semicolon that ends one", () => {
    expect(
      texts(`SELECT 'a;b', "c;d", \`e;f\`; -- not; here
        /* nor; here */ SELECT 2;;
        SELECT 'it''s; fine'`),
    ).toEqual([
      "SELECT 'a;b', \"c;d\", `e;f`",
      "SELECT 2",
      "SELECT 'it''s; fine'",
    ]);
    expect(texts(" ; -- nothing\n")).toEqual([]);
    expect(texts("SELECT 'open; ")).toEqual(["SELECT 'open;"]);
  });

  it("keeps a trigger in one piece, and a transaction in several", () => {
    const trigger = `CREATE TEMP TRIGGER t AFTER INSERT ON a BEGIN
      UPDATE a SET x = CASE WHEN x > 1 THEN 1 ELSE 0 END;
      DELETE FROM b;
    END`;
    expect(texts(`${trigger}; SELECT 1`)).toEqual([trigger, "SELECT 1"]);
    expect(texts("BEGIN; DELETE FROM a; END; SELECT 1")).toHaveLength(4);
  });

  it("knows where each one starts", () => {
    expect(
      splitStatements("-- first\nSELECT 1;\n\n  SELECT 2").map(
        ({ line }) => line,
      ),
    ).toEqual([2, 4]);
  });
});

it("leaves only the tables of a script, without anything in them", () => {
  const script = `-- Asha earns most
    CREATE TABLE people (id INT, name TEXT /* Asha */);
    INSERT INTO people VALUES (1, 'Asha; CREATE TABLE x');
    create temp table "odd;name" (pay INT DEFAULT 0);
    CREATE TABLE best AS SELECT 'Asha' AS name;
    CREATE TABLE more (a) AS VALUES ('Asha');
    UPDATE people SET name = 'Asha'`;
  const tables = withoutRows(script);
  expect(tables).not.toContain("Asha");
  expect(splitStatements(tables)).toHaveLength(2);
  const db = new DatabaseSync(":memory:");
  db.exec(tables);
  expect(db.prepare("SELECT id, name FROM people").all()).toEqual([]);
  expect(withoutRows("")).toBe("");
});
