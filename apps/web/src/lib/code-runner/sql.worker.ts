import initSqlJs from "sql.js/dist/sql-wasm-browser.js";

import { listTables, runSql } from "./sql";
import type { SqlJob } from "./sql-worker-client";

const wasm = new URL(
  "sql.js/dist/sql-wasm-browser.wasm",
  import.meta.url,
).toString();
const sql = initSqlJs({ locateFile: () => wasm });

self.onmessage = async ({ data }: MessageEvent<SqlJob>) => {
  self.postMessage(
    "run" in data
      ? runSql(await sql, data.run)
      : listTables(await sql, data.setup),
  );
};
