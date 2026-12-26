import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "../harness/factories";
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
  await setPassword(room.classmate, PASSWORD);
});

afterAll(async () => {
  await browser?.close();
  await app?.stop();
});

/** From the form of the page that is open. */
async function enter(page: Page, { username }: TestUser) {
  await page.getByLabel("Email or Username").fill(username);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function signIn(page: Page) {
  // Until its requests settle, the form is server-rendered HTML without handlers.
  await page.goto("/sign-in?look=new", { waitUntil: "networkidle" });
  await enter(page, room.student);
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

const SYLLABUS = `# Processes and threads
Process states
Context switch https://example.test/switch
# Scheduling
Round robin`;

const trackersOf = async ({ id: userId }: TestUser) => {
  const where = { userId, deletedAt: null };
  const [trackers, ticks] = await Promise.all([
    db.tracker.findMany({ where }),
    db.trackerEntry.count({ where }),
  ]);
  return trackers.map(({ title, perDay, items }) => ({
    title,
    perDay,
    items: (items as { title: string }[]).map((item) => item.title),
    ticks,
  }));
};

describe("a tracker of a student", () => {
  it("goes to a friend as a list at zero", async () => {
    const list = {
      title: "Operating systems",
      items: ["Process states", "Context switch", "Round robin"],
    };
    let link = "";

    await visit(browser, "own-tracker", async (page) => {
      await signIn(page);
      await page.getByRole("link", { name: "Trackers", exact: true }).click();
      await page.getByRole("button", { name: "A list to finish" }).click();
      await page.getByLabel("Name").fill(list.title);
      await page.getByLabel("The list").fill(SYLLABUS);
      await page.getByRole("button", { name: "Start", exact: true }).click();

      await page.getByRole("checkbox", { name: "Process states" }).click();
      await page
        .getByRole("progressbar", { name: list.title, exact: true })
        .and(page.locator("[aria-valuenow='1']"))
        .waitFor();
      await expect
        .poll(() => trackersOf(room.student), { timeout: 20_000 })
        .toEqual([{ ...list, perDay: 1, ticks: 1 }]);

      await page.getByRole("button", { name: "Share", exact: true }).click();
      const address = page.getByRole("dialog").getByText("/t/operating-");
      link = (await address.innerText()).replace(/^.*?\//, "/");
      expect(link).toMatch(/^\/t\/operating-systems-\w{7}$/);
    });

    await visit(browser, "tracker-of-a-friend", async (page) => {
      await page.goto(`${link}?look=new`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { name: list.title }).waitFor();
      expect(await page.locator("body").innerText()).not.toContain(
        room.student.username,
      );
      await page.getByRole("button", { name: "Use this too" }).click();
      await page.waitForURL("**/sign-in**", { waitUntil: "networkidle" });
      await enter(page, room.classmate);

      await page.waitForURL("**/trackers/shared**");
      await page.getByRole("button", { name: "Use this too" }).click();
      await page.waitForURL("**/trackers/detail**");
      await page.getByText("0 of 3", { exact: true }).waitFor();
      await expect
        .poll(() => trackersOf(room.classmate), { timeout: 20_000 })
        .toEqual([{ ...list, perDay: 1, ticks: 0 }]);
    });
  });
});

describe("the focus timer of a student", () => {
  const secondsOf = (face: string) => {
    const [minutes = 0, seconds = 0] = face.split(":").map(Number);
    return minutes * 60 + seconds;
  };
  const session = () =>
    db.focusSession.findFirstOrThrow({ where: { userId: room.student.id } });

  it("runs on every page, after a reload, and in another browser", async () => {
    await visit(browser, "focus", async (page) => {
      await signIn(page);
      await page.keyboard.press("n");
      await add(page, "Practise scales");
      const title = page.getByRole("button", { name: "Open Practise scales" });
      await title.hover();
      await page
        .getByRole("button", { name: "Focus on Practise scales" })
        .click();
      await page.getByText("Running since").waitFor();

      const small = page.getByRole("banner").getByRole("link", {
        name: /^\d\d:\d\d/,
      });
      await page.getByRole("link", { name: "Courses", exact: true }).click();
      await page.waitForURL("**/courses");
      await small.waitFor();
      await page.reload();
      await small.click();
      await page.waitForURL("**/focus");
      const face = page.getByRole("timer").locator("b");
      const before = secondsOf(await face.innerText());
      expect(before).toBeGreaterThan(23 * 60);
      expect(before).toBeLessThanOrEqual(25 * 60);
      await expect
        .poll(async () => secondsOf(await face.innerText()), {
          timeout: 10_000,
        })
        .toBeLessThan(before);

      await page.getByRole("button", { name: "Pause" }).click();
      await page.getByText("paused", { exact: true }).waitFor();
      await expect
        .poll(async () => (await session()).pausedAt, { timeout: 20_000 })
        .not.toBeNull();
      const left = await face.innerText();

      await visit(browser, "focus-elsewhere", async (other) => {
        await signIn(other);
        await other.getByRole("button", { name: "Go on" }).waitFor();
        await other
          .getByRole("banner")
          .getByRole("link", { name: `${left} Practise scales Paused` })
          .waitFor();
      });
    });
  });
});
