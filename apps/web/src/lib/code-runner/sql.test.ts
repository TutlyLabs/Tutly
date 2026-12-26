import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import { beforeAll, describe, expect, it } from "vitest";

import { limitsFor, type SqlRun, type SqlTest } from "@tutly/utils/code-run";

import { runSql } from "./sql";

let sql: SqlJsStatic;
beforeAll(async () => {
  const wasm = createRequire(import.meta.url).resolve(
    "sql.js/dist/sql-wasm.wasm",
  );
  sql = await initSqlJs({ wasmBinary: readFileSync(wasm) as never });
});

const SETUP = `
  CREATE TABLE staff (id INT, name VARCHAR(20), salary INT, joined DATE);
  INSERT INTO staff VALUES (1, 'Asha', 50000, '2024-06-01'), (2, 'Ravi', 40000, '2025-01-15');`;

const solve = (
  query: string,
  test: Partial<SqlTest> = {},
  changes: Partial<SqlRun> = {},
) =>
  runSql(sql, {
    language: "sql",
    files: { "query.sql": query },
    limits: limitsFor("sql"),
    tests: [{ id: "1", setup: SETUP, ...test }],
    ...changes,
  }).results[0]!;

describe("SQL in the browser", () => {
  it("shows the table of the last query", () => {
    expect(solve("SELECT 1; SELECT name FROM staff WHERE id = 2;")).toEqual({
      id: "1",
      outcome: "RAN",
      timeMs: expect.any(Number),
      table: { columns: ["name"], rows: [["Ravi"]] },
    });
  });

  it("knows what colleges teach", () => {
    expect(
      solve(
        'SELECT CONCAT(`name`, "!") AS n, YEAR(joined) AS y FROM staff ORDER BY y DESC LIMIT 0, 1',
      ).table,
    ).toEqual({ columns: ["n", "y"], rows: [["Ravi!", 2025]] });
  });

  it("minds the order only when it matters", () => {
    const expected = { columns: ["name"], rows: [["Ravi"], ["Asha"]] };
    const query = "SELECT name FROM staff ORDER BY id";
    expect(solve(query, { expected }).outcome).toBe("WRONG_OUTPUT");
    expect(
      solve(query, { expected }, { compare: { by: "lines", anyOrder: true } })
        .outcome,
    ).toBe("PASSED");
  });

  it("reads the table that was changed", () => {
    const test = {
      readWith: "SELECT salary FROM staff WHERE id = 1",
      expected: { columns: ["salary"], rows: [[55000]] },
    };
    expect(
      solve("UPDATE staff SET salary = salary * 1.1 WHERE id = 1", test)
        .outcome,
    ).toBe("PASSED");
    expect(solve("SELECT 55000", test).outcome).toBe("WRONG_OUTPUT");
  });

  it("names the line of the statement that is wrong", () => {
    expect(solve("SELECT 1;\n\nSELECT nam FROM staff")).toMatchObject({
      outcome: "CRASHED",
      stderr: "no such column: nam",
      place: { file: "query.sql", line: 3 },
    });
  });

  it("starts every test with fresh tables", () => {
    const { results } = runSql(sql, {
      language: "sql",
      files: { "query.sql": "DELETE FROM staff; SELECT COUNT(*) FROM staff" },
      limits: limitsFor("sql"),
      tests: [
        { id: "a", setup: SETUP },
        { id: "b", setup: SETUP },
      ],
    });
    expect(results.map(({ table }) => table?.rows)).toEqual([[[0]], [[0]]]);
  });

  it("stops a table that never ends", () => {
    expect(
      solve(
        "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT i FROM n",
      ).outcome,
    ).toBe("TOO_MUCH_OUTPUT");
  });
});
