import type {
  CodeResult,
  SqlRun,
  SqlTable,
  SqlTest,
  TestResult,
} from "@tutly/utils/code-run";
import { judgeTable, LANGUAGES } from "@tutly/utils/code-run";
import type { SqlStatement } from "@tutly/utils/code-sql";
import { splitStatements, SQL_FUNCTIONS } from "@tutly/utils/code-sql";
import type { Database, SqlJsStatic, SqlValue } from "sql.js";

type Answer =
  | { table: SqlTable | null }
  | { message: string; line: number }
  | { isTooMuch: true };

function openDatabase(sql: SqlJsStatic): Database {
  const db = new sql.Database();
  // The library reads the number of values from the length, and -1 is any.
  for (const { name, size, run } of SQL_FUNCTIONS)
    db.create_function(
      name,
      Object.defineProperty(run.bind(null), "length", { value: size }),
    );
  return db;
}

/** The table of the last statement that has one. */
function read(db: Database, statements: SqlStatement[], limit: number): Answer {
  let table: SqlTable | null = null;
  let size = 0;
  for (const { text, line } of statements) {
    try {
      const statement = db.prepare(text);
      try {
        const columns = statement.getColumnNames();
        const rows: SqlValue[][] = [];
        while (statement.step()) {
          const row = statement.get();
          size += JSON.stringify(row).length;
          if (size > limit) return { isTooMuch: true };
          rows.push(row);
        }
        if (columns.length > 0)
          table = { columns, rows: rows as SqlTable["rows"] };
      } finally {
        statement.free();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { message, line };
    }
  }
  return { table };
}

const NOTHING: SqlTable = { columns: [], rows: [] };

function runTest(
  sql: SqlJsStatic,
  { id, setup, readWith, expected }: SqlTest,
  statements: SqlStatement[],
  run: SqlRun,
): TestResult {
  const limit = run.limits.outputKb * 1024;
  const db = openDatabase(sql);
  try {
    const ready = read(db, splitStatements(setup), Infinity);
    if ("message" in ready)
      return {
        id,
        outcome: "CRASHED",
        stderr: `The tables of this test could not be made: ${ready.message}`,
      };
    const startedAt = performance.now();
    const own = read(db, statements, limit);
    const answer =
      readWith && "table" in own
        ? read(db, splitStatements(readWith), limit)
        : own;
    const timeMs = Math.round(performance.now() - startedAt);
    if ("isTooMuch" in answer)
      return { id, outcome: "TOO_MUCH_OUTPUT", timeMs };
    if ("message" in answer)
      return {
        id,
        outcome: "CRASHED",
        timeMs,
        stderr: answer.message,
        place: { file: LANGUAGES.sql.mainFile, line: answer.line },
      };
    const table = answer.table ?? NOTHING;
    const outcome = !expected
      ? "RAN"
      : judgeTable(table, expected, run.compare)
        ? "PASSED"
        : "WRONG_OUTPUT";
    return { id, outcome, timeMs, table };
  } finally {
    db.close();
  }
}

export function runSql(sql: SqlJsStatic, run: SqlRun): CodeResult {
  const statements = splitStatements(run.files[LANGUAGES.sql.mainFile] ?? "");
  return {
    status: "DONE",
    results: run.tests.map((test) => runTest(sql, test, statements, run)),
  };
}

export interface NamedTable {
  name: string;
  table: SqlTable;
}

/** The tables a test makes, for showing them beside the text. */
export function listTables(sql: SqlJsStatic, setup: string): NamedTable[] {
  const db = openDatabase(sql);
  const show = (query: string) => {
    const answer = read(db, [{ text: query, line: 1 }], Infinity);
    return ("table" in answer && answer.table) || NOTHING;
  };
  try {
    read(db, splitStatements(setup), Infinity);
    const names = show(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
    );
    return names.rows.map(([value]) => {
      const name = String(value);
      const quoted = `"${name.replaceAll('"', '""')}"`;
      return { name, table: show(`SELECT * FROM ${quoted} LIMIT 51`) };
    });
  } finally {
    db.close();
  }
}
