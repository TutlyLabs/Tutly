import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "../harness/factories";
import { createClassroom, setPassword } from "../harness/factories";
import { launchBrowser, startApp, visit } from "./app";

const PASSWORD = "correct-horse-battery";

let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
let room: Classroom;

beforeAll(async () => {
  [app, browser] = await Promise.all([startApp(), launchBrowser()]);
  room = await createClassroom();
  await setPassword(room.student, PASSWORD);
});

afterAll(async () => {
  await browser?.close();
  await app?.stop();
});

async function signIn(page: Page) {
  // Until its requests settle, the form is server-rendered HTML without handlers.
  await page.goto("/sign-in?look=new", { waitUntil: "networkidle" });
  await page.getByLabel("Email or Username").fill(room.student.username);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
  await page.getByText("Only you see your own todos.").waitFor();
}

/** The line keeps the focus, so the next one can follow at once. */
const add = async (page: Page, line: string) => {
  await page.keyboard.type(line);
  await page.keyboard.press("Enter");
};

const stored = async () => {
  const todos = await db.todo.findMany({
    where: { userId: room.student.id },
    orderBy: { order: "asc" },
  });
  return todos.map(({ title, doneAt }) => [title, doneAt !== null]);
};

describe("the daily list of a student", () => {
  it("keeps todos, also without a connection", async () => {
    await visit(browser, "daily-list", async (page) => {
      await signIn(page);
      await page.getByRole("heading", { name: "First steps" }).waitFor();
      await page.getByText(room.cls.title).waitFor();

      await page.keyboard.press("n");
      await add(page, "DBMS record by tomorrow 10am");
      await page.getByText("Due tomorrow, 10:00 am").waitFor();
      await expect
        .poll(stored, { timeout: 20_000 })
        .toEqual([["DBMS record", false]]);

      await page.context().setOffline(true);
      await add(page, "Call home");
      await page.getByRole("button", { name: "Open Call home" }).waitFor();
      await page.getByText("No connection.").waitFor();
      expect(await stored()).toHaveLength(1);

      await page.context().setOffline(false);
      await expect.poll(stored, { timeout: 20_000 }).toEqual([
        ["DBMS record", false],
        ["Call home", false],
      ]);

      await page.getByRole("checkbox", { name: "Call home" }).click();
      await page.getByText("1 today").waitFor();
      await expect.poll(stored, { timeout: 20_000 }).toEqual([
        ["DBMS record", false],
        ["Call home", true],
      ]);

      await page.reload();
      await page.getByRole("button", { name: "Open DBMS record" }).waitFor();
      await page.getByText("1 today").waitFor();

      // Once the page is kept, it opens without a connection as well.
      const isKept = () =>
        page.evaluate(async () => !!(await caches.match("/dashboard")));
      await expect.poll(isKept, { timeout: 30_000 }).toBe(true);
      await page.context().setOffline(true);
      await page.reload();
      await page.getByRole("button", { name: "Open DBMS record" }).waitFor();
      await page.context().setOffline(false);
      await page.getByText("No connection.").waitFor({ state: "hidden" });

      await page
        .getByRole("button", { name: `Account of ${room.student.name}` })
        .click();
      await page.getByRole("menuitem", { name: "Log out" }).click();
      await page.waitForURL("**/sign-in**");
      const left = await page.evaluate(() =>
        Object.keys(localStorage).filter((key) => /plan|session/.test(key)),
      );
      expect(left).toEqual([]);
    });
  });
});
