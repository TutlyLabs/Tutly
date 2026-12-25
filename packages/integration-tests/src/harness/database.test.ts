import { describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import { assertLocalServer, databaseUrl } from "./database";

describe("test database guard", () => {
  it.each([
    "postgresql://postgres:postgres@db.example.com:5432/postgres",
    "postgresql://postgres:postgres@10.0.0.4:5432/postgres",
    "postgresql://postgres:postgres@localhost.example.com:5432/postgres",
    "postgresql://postgres:postgres@localhost:5432/postgres?host=db.example.com",
  ])("refuses %s", (url) => {
    expect(() => assertLocalServer(url)).toThrow();
  });

  it("refuses database names it did not create", () => {
    const server = "postgresql://postgres:postgres@localhost:5432/postgres";
    expect(() => databaseUrl(server, "tutly_local")).toThrow();
    expect(() => databaseUrl(server, "tutly_tests")).toThrow();
  });

  it("connects product code to this worker's own database", async () => {
    const [row] = await db.$queryRaw<
      { name: string }[]
    >`SELECT current_database() AS name`;
    expect(row?.name).toMatch(/^tutly_tests_p\d+_w\w+$/);
  });
});
