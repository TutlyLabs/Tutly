const TABLE = /^(?:CREATE|ALTER|DROP) TABLE (?:IF (?:NOT )?EXISTS )?("[^"]+"(?:\."[^"]+")?)/i;

function statements(sql) {
  return sql
    .replace(/^\s*--.*$/gm, "")
    .split(/;\s*(?:\n|$)/)
    .map((statement) => statement.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

// Splits "ADD COLUMN a, DROP COLUMN b" without splitting "DECIMAL(10,2)".
function clauses(text) {
  const parts = [""];
  let depth = 0;
  let quoted = false;
  for (const char of text) {
    if (char === "'") quoted = !quoted;
    if (!quoted && char === "(") depth += 1;
    if (!quoted && char === ")") depth -= 1;
    if (char === "," && depth === 0 && !quoted) parts.push("");
    else parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim());
}

const quotedNames = (text) => [...text.matchAll(/"([^"]+)"/g)].map((match) => match[1]);

/**
 * Can code written for the old schema keep running once this SQL is applied?
 * Anything not recognised counts as breaking.
 */
export function analyseMigration(sql) {
  const all = statements(sql);
  const newTables = new Set();
  const newColumns = new Set();
  for (const statement of all) {
    const table = TABLE.exec(statement)?.[1];
    if (/^CREATE TABLE/i.test(statement)) newTables.add(table);
    if (/^ALTER TABLE/i.test(statement)) {
      for (const clause of clauses(statement.replace(TABLE, ""))) {
        const column = /^ADD COLUMN "([^"]+)"/i.exec(clause)?.[1];
        if (column) newColumns.add(`${table}.${column}`);
      }
    }
  }
  const touchesOnlyNew = (table, columns) =>
    newTables.has(table) || columns.some((column) => newColumns.has(`${table}.${column}`));

  const clauseIsSafe = (table, clause) => {
    if (newTables.has(table)) return true;
    if (/^ADD COLUMN /i.test(clause)) {
      return !/ NOT NULL/i.test(clause) || / DEFAULT /i.test(clause);
    }
    if (/^ADD CONSTRAINT "[^"]+" (?:FOREIGN KEY|UNIQUE)/i.test(clause)) {
      const columns = quotedNames(/(?:FOREIGN KEY|UNIQUE) \(([^)]*)\)/i.exec(clause)?.[1] ?? "");
      return touchesOnlyNew(table, columns);
    }
    return /^(?:DROP CONSTRAINT |ALTER COLUMN "[^"]+" SET DEFAULT )/i.test(clause);
  };

  const statementIsSafe = (statement) => {
    if (/^CREATE (?:TABLE|SCHEMA|TYPE|SEQUENCE|EXTENSION|INDEX) /i.test(statement)) return true;
    if (/^DROP INDEX /i.test(statement)) return true;
    if (/^ALTER TYPE "[^"]+"(?:\."[^"]+")? ADD VALUE /i.test(statement)) return true;
    const unique = /^CREATE UNIQUE INDEX "[^"]+" ON ("[^"]+"(?:\."[^"]+")?) ?\(([^)]*)\)/i.exec(
      statement,
    );
    if (unique) return touchesOnlyNew(unique[1], quotedNames(unique[2]));
    if (/^ALTER TABLE /i.test(statement)) {
      const table = TABLE.exec(statement)?.[1];
      return clauses(statement.replace(TABLE, "")).every((clause) => clauseIsSafe(table, clause));
    }
    return false;
  };

  const breaking = all.filter((statement) => !statementIsSafe(statement));
  return { changed: all.length > 0, safe: breaking.length === 0, breaking };
}
