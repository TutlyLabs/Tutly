/** The part of the library that we use; it comes without types. */
declare module "sql.js" {
  export type SqlValue = string | number | Uint8Array | null;

  export interface Statement {
    getColumnNames(): string[];
    step(): boolean;
    get(): SqlValue[];
    free(): void;
  }

  export interface Database {
    prepare(sql: string): Statement;
    create_function(
      name: string,
      run: (...values: never[]) => unknown,
    ): Database;
    close(): void;
  }

  export interface SqlJsStatic {
    Database: new () => Database;
  }

  export default function initSqlJs(options?: {
    locateFile?: (file: string) => string;
    wasmBinary?: ArrayBuffer;
  }): Promise<SqlJsStatic>;
}

declare module "sql.js/dist/sql-wasm-browser.js" {
  export { default } from "sql.js";
}
