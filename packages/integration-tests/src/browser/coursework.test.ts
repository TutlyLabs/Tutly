import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "../harness/factories";
import {
  createClassroom,
  createSubmission,
  createUser,
  enroll,
  setPassword,
  uid,
} from "../harness/factories";
import { launchBrowser, startApp, visit } from "./app";

const PASSWORD = "correct-horse-battery";

let app: Awaited<ReturnType<typeof startApp>>;
let browser: Browser;
let room: Classroom;

beforeAll(async () => {
  [app, browser] = await Promise.all([startApp(), launchBrowser()]);
});

afterAll(async () => {
  await browser?.close();
  await app?.stop();
});

beforeEach(async () => {
  room = await createClassroom();
  await setPassword(room.student, PASSWORD);
  await setPassword(room.instructor, PASSWORD);
});

async function signIn(page: Page, user: TestUser) {
  // Until its requests settle, the form is server-rendered HTML without handlers.
  await page.goto("/sign-in", { waitUntil: "networkidle" });
  await page.getByLabel("Email or Username").fill(user.username);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
  await page.getByRole("heading", { name: user.name }).waitFor();
}

/** Opens a meeting report, whose names start with the student's username. */
async function openAttendanceFile(page: Page, names: string[]) {
  await signIn(page, room.instructor);
  await page.goto(
    `/tutor/attendance?courseId=${room.course.id}&classId=${room.cls.id}`,
  );
  await page.getByRole("button", { name: "Show Class Attendance" }).click();
  const input = page.getByTitle("Upload attendance file");
  await expect.poll(() => input.isEnabled(), { timeout: 20_000 }).toBe(true);

  const at = "12/25/2026 10:00:00 AM";
  const report = [
    "Meeting ID,Topic",
    "1,Class",
    "Participants,",
    "Name (Original Name),User Email,Join Time,Leave Time,Duration (Minutes),Recording Disclaimer Response,In Waiting Room",
    ...names.map((name) => `${name},,${at},${at},60,,No`),
  ].join("\n");
  await input.setInputFiles({
    name: "participants.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(report),
  });
}

describe("coursework in the browser", () => {
  it("lets a student sign in, open an assignment and submit it", async () => {
    await visit(browser, "student-submits", async (page) => {
      await signIn(page, room.student);

      await page.goto("/assignments");
      await page.getByText(room.assignment.title, { exact: true }).click();
      await page.waitForURL(`**/assignments/detail?id=${room.assignment.id}`);

      await page.getByRole("button", { name: "Submit External Link" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Link").fill("https://example.test/my-work");
      await dialog.getByRole("button", { name: "Submit Assignment" }).click();
      await expect
        .poll(
          () =>
            db.submission.findMany({
              where: { attachmentId: room.assignment.id },
            }),
          { timeout: 20_000 },
        )
        .toMatchObject([
          {
            status: "SUBMITTED",
            submissionLink: "https://example.test/my-work",
            enrolledUserId: room.enrollment.id,
          },
        ]);

      await page.reload();
      await page.getByRole("row").getByRole("link", { name: "View" }).waitFor();
    });
  });

  it("lets an instructor open a submission and grade it", async () => {
    const submission = await createSubmission(room.enrollment, room.assignment);

    await visit(browser, "instructor-grades", async (page) => {
      await signIn(page, room.instructor);

      await page.goto(`/assignments/detail?id=${room.assignment.id}`);
      const row = page.getByRole("row", { name: room.student.username });
      await row.getByRole("link", { name: "Evaluate" }).click();
      await page.waitForURL("**/assignments/evaluate?**");

      await row.getByRole("button", { name: "Edit" }).click();
      await row.getByRole("spinbutton").fill("8");
      await row.getByRole("button", { name: "Save" }).click();
      await expect
        .poll(
          () => db.point.findMany({ where: { submissionId: submission.id } }),
          { timeout: 20_000 },
        )
        .toMatchObject([{ category: "OTHER", score: 8 }]);

      await page.reload();
      await row.getByRole("cell", { name: "8", exact: true }).first().waitFor();
    });
  });

  describe("an uploaded attendance file", () => {
    let student: TestUser;
    let unknown: string;

    beforeEach(async () => {
      student = await createUser(room.organization, { username: uid() });
      await enroll(student, room.course, room.mentor);
      unknown = `${uid()} Unknown`;
    });

    const matchedRow = (page: Page) =>
      page
        .getByRole("row", { name: student.username })
        .getByText("60", { exact: true })
        .waitFor();

    it("stores the students of the course", async () => {
      await visit(browser, "instructor-uploads-attendance", async (page) => {
        await openAttendanceFile(page, [
          `${student.username} Enrolled`,
          unknown,
        ]);
        await matchedRow(page);
        await page.getByRole("button", { name: "Upload", exact: true }).click();
        await expect
          .poll(
            () => db.attendance.findMany({ where: { classId: room.cls.id } }),
            { timeout: 20_000 },
          )
          .toMatchObject([
            {
              username: student.username,
              attended: true,
              attendedDuration: 60,
            },
          ]);
      });
    });

    it.fails("shows a name that matches no student", async () => {
      let shown = 0;
      await visit(browser, "instructor-sees-unknown-name", async (page) => {
        await openAttendanceFile(page, [
          `${student.username} Enrolled`,
          unknown,
        ]);
        await matchedRow(page);
        shown = await page.getByText(unknown).count();
      });
      expect(shown).toBeGreaterThan(0);
    });
  });

  it("lets an instructor delete a class that has attendance", async () => {
    await db.attendance.create({
      data: { classId: room.cls.id, username: room.student.username },
    });

    await visit(browser, "instructor-deletes-class", async (page) => {
      await signIn(page, room.instructor);
      await page.goto(`/courses/detail?id=${room.course.id}`);
      await page.getByText(room.cls.title).first().waitFor();

      await page.goto(
        `/courses/class?id=${room.course.id}&classId=${room.cls.id}`,
      );
      await page.getByRole("button", { name: "Delete class" }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Delete Class" })
        .click();

      await page.waitForURL(`**/courses/detail?id=${room.course.id}`);
      await page.getByRole("heading", { name: room.course.title }).waitFor();
      await page.getByText(room.cls.title).first().waitFor({ state: "hidden" });
      expect(await db.class.count({ where: { id: room.cls.id } })).toBe(0);
    });
  });
});
