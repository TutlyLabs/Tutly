/**
 * Runs one SQL answer: makes the tables, runs the student's statements and
 * gives back a table as JSON. The table that is expected is not in here.
 */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { splitStatements, SQL_FUNCTIONS } from "./code-sql.mjs";

const { setup, query, readWith } = JSON.parse(readFileSync(0, "utf8"));
const db = new DatabaseSync(":memory:");
for (const { name, size, run } of SQL_FUNCTIONS) {
  db.function(name, { varargs: size < 0 }, run);
}

const toValue = (value) =>
  typeof value === "bigint"
    ? Number(value)
    : value instanceof Uint8Array
      ? Buffer.from(value).toString()
      : value;

/** The table of the last statement that has one. */
function run(sql) {
  let table = null;
  for (const { text, line } of splitStatements(sql)) {
    try {
      const statement = db.prepare(text);
      statement.setReadBigInts(true);
      const columns = statement.columns().map(({ name }) => name);
      if (columns.length === 0) {
        statement.run();
        continue;
      }
      statement.setReturnArrays(true);
      const rows = statement.all().map((row) => row.map(toValue));
      table = { columns, rows };
    } catch (error) {
      error.line = line;
      throw error;
    }
  }
  return table;
}

function answer() {
  try {
    run(setup);
  } catch (error) {
    return { error: error.message, isSetup: true };
  }
  try {
    const table = run(query);
    return { table: readWith ? run(readWith) : table };
  } catch (error) {
    return { error: error.message, line: error.line };
  }
}

process.stdout.write(JSON.stringify(answer()));
