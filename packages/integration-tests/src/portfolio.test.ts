import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";
import {
  readWork,
  writeSandpackTemplate,
  writeSubmission,
} from "@tutly/storage";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError } from "./harness/expect";
import {
  createAssignment,
  createClassroom,
  createSubmission,
  createUser,
  enroll,
  uid,
} from "./harness/factories";
import { storedObjects } from "./harness/object-store";
import { anonymous, as } from "./harness/session";

const DAY = 24 * 60 * 60 * 1000;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString("base64");
const PROJECT = {
  template: "static",
  files: { "/index.html": "<h1>Mine</h1>" },
  customSetup: {},
  externalResources: [],
};

let room: Classroom;
let visitor: Api;
let classmate: Api;
let mentor: Api;

beforeAll(async () => {
  room = await createClassroom();
  [visitor, classmate, mentor] = await Promise.all([
    anonymous(),
    as(room.classmate),
    as(room.mentor),
  ]);
});

async function newStudent() {
  const user = await createUser(room.organization);
  const enrollment = await enroll(user, room.course, room.mentor);
  return { user, enrollment, api: await as(user) };
}
type Student = Awaited<ReturnType<typeof newStudent>>;

async function handIn(
  { enrollment }: Student,
  assignment: Parameters<typeof createAssignment>[1] = {},
  marks: Parameters<typeof createSubmission>[2] = { OTHER: 7 },
) {
  const task = await createAssignment(room.cls, assignment);
  return { task, work: await createSubmission(enrollment, task, marks) };
}

const pageWork = async (viewer: Api, address: string) => {
  const page = await viewer.users.getPublicProfile({ username: address });
  if ("isPrivate" in page) throw new Error("expected a page");
  return page.work;
};

async function openToAnyone({ api }: Student) {
  const { handle } = await api.profile.setHandle({
    handle: `p-${uid().toLowerCase()}`,
  });
  await api.profile.setAudience({ audience: "ANYONE", isAdult: true });
  return handle;
}

describe("choosing work", () => {
  it("offers what is marked or past its deadline, and nothing earlier", async () => {
    const student = await newStudent();
    const marked = await handIn(student);
    const unmarked = await handIn(student, {}, {});
    const past = await handIn(
      student,
      { dueDate: new Date(Date.now() - DAY) },
      {},
    );
    const running = await handIn(student, {
      dueDate: new Date(Date.now() + DAY),
    });

    const offered = await student.api.portfolio.handIns();
    const waits = (id: string) =>
      offered.find((each) => each.submissionId === id)?.waitsFor;
    expect(waits(marked.work.id)).toBeNull();
    expect(waits(past.work.id)).toBeNull();
    expect(waits(unmarked.work.id)).toBe("SCORE");
    expect(waits(running.work.id)).toBe("DEADLINE");

    await expectError(
      student.api.portfolio.add({ source: { submissionId: running.work.id } }),
      "BAD_REQUEST",
    );
    await expectError(
      student.api.portfolio.add({ source: { submissionId: unmarked.work.id } }),
      "BAD_REQUEST",
    );
  });

  it("starts with hand-ins that have something to show", async () => {
    const student = await newStudent();
    const mode = { submissionMode: "HTML_CSS_JS" } as const;
    const [empty, page, early] = [
      await handIn(student, mode),
      await handIn(student, mode),
      await handIn(student, mode),
    ];
    const link = await handIn(student);
    await writeSubmission(
      {
        orgId: room.organization.id,
        courseId: room.course.id,
        assignmentId: page.task.id,
      },
      page.work.id,
      { "/index.html": "<h1>Mine</h1>" },
    );
    await db.submission.update({
      where: { id: early.work.id },
      data: { data: { "/index.html": "<h1>Early</h1>" } },
    });

    const ids = (await student.api.portfolio.start()).map(
      ({ submissionId }) => submissionId,
    );
    expect(ids).toEqual([early.work.id, page.work.id, link.work.id]);
    expect(ids).not.toContain(empty.work.id);
  });

  it("belongs to the student who handed it in", async () => {
    const [student, other] = await Promise.all([newStudent(), newStudent()]);
    const { work } = await handIn(student);
    await expectError(
      other.api.portfolio.add({ source: { submissionId: work.id } }),
      "NOT_FOUND",
    );
    await expectDenied(visitor.portfolio.work());
  });

  it("is edited, put in order and removed", async () => {
    const student = await newStudent();
    const { task, work } = await handIn(student);
    const { portfolio } = student.api;
    const first = await portfolio.add({ source: { submissionId: work.id } });
    const second = await portfolio.add({
      source: { project: PROJECT },
      title: "My shop",
      sentence: "A small shop",
    });
    await expectError(
      portfolio.add({ source: { submissionId: work.id } }),
      "BAD_REQUEST",
    );

    await portfolio.edit({ id: first.id, title: "Movie search" });
    await portfolio.arrange({ ids: [second.id, first.id] });
    await expectError(portfolio.arrange({ ids: [first.id] }), "BAD_REQUEST");
    await expectError(
      portfolio.arrange({ ids: [first.id, first.id] }),
      "BAD_REQUEST",
    );
    expect(await portfolio.work()).toMatchObject([
      { title: "My shop", sentence: "A small shop", link: null },
      {
        title: "Movie search",
        link: "https://example.test/work",
        assignment: task.title,
        course: room.course.title,
        kind: "LINK",
        reviewedAt: expect.any(Date),
        testsPassed: false,
      },
    ]);

    await portfolio.remove({ id: second.id });
    expect(await portfolio.work()).toHaveLength(1);
    await expect(readWork(student.user.id, second.id)).rejects.toThrow();
    await expectError(portfolio.remove({ id: second.id }), "NOT_FOUND");
  });

  it("stops at six projects, also when two tabs add at once", async () => {
    const { api } = await newStudent();
    const add = () => api.portfolio.add({ source: { project: PROJECT } });
    for (let n = 0; n < 5; n++) await add();
    const results = await Promise.allSettled([add(), add()]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(await api.portfolio.work()).toHaveLength(6);
  });
});

describe("running chosen work", () => {
  async function sandboxWork(student: Student) {
    const { task, work } = await handIn(student, { submissionMode: "SANDBOX" });
    const locator = {
      orgId: room.organization.id,
      courseId: room.course.id,
      assignmentId: task.id,
    };
    await writeSandpackTemplate(locator, {
      template: "react",
      files: {
        "/App.js": "starter",
        "/App.test.js": "SECRET visible test",
        "/__hidden__/b.test.js": "SECRET hidden test",
        "/solution.js": "SECRET solution",
        "/notes.md": { code: "SECRET notes", hidden: true },
      },
    });
    await writeSubmission(locator, work.id, { "/App.js": "my app" });
    return { locator, work };
  }

  it("gives visitors the student's code without tests or solution", async () => {
    const student = await newStudent();
    const { locator, work } = await sandboxWork(student);
    const { id } = await student.api.portfolio.add({
      source: { submissionId: work.id },
    });
    const address = await openToAnyone(student);

    const project = await visitor.portfolio.run({ address, id });
    expect(project).toMatchObject({
      template: "react",
      files: { "/App.js": "my app" },
    });
    expect(JSON.stringify(project)).not.toContain("SECRET");

    await writeSubmission(locator, work.id, { "/App.js": "newer" });
    const code = async () =>
      (await visitor.portfolio.run({ address, id })).files["/App.js"];
    expect(await code()).toBe("my app");
    await student.api.portfolio.update({ id });
    expect(await code()).toBe("newer");
  });

  it("shows a student their own hand-in before it is chosen", async () => {
    const [student, other] = await Promise.all([newStudent(), newStudent()]);
    const { work } = await sandboxWork(student);
    const look = (api: Api) =>
      api.portfolio.handInProject({ submissionId: work.id });
    expect((await look(student.api)).files).toEqual({ "/App.js": "my app" });
    await expectError(look(other.api), "NOT_FOUND");
    await expectError(look(mentor), "NOT_FOUND");
  });

  it("follows who may see the profile and its projects", async () => {
    const student = await newStudent();
    const { id } = await student.api.portfolio.add({
      source: { project: PROJECT },
    });
    const address = student.user.username;
    const run = (viewer: Api, at = address) =>
      viewer.portfolio.run({ address: at, id });

    expect((await run(classmate)).files).toEqual(PROJECT.files);
    await expectError(run(visitor), "NOT_FOUND");
    const handle = await openToAnyone(student);
    expect((await run(visitor, handle)).files).toEqual(PROJECT.files);

    await student.api.profile.setHiddenSections({ sections: ["projects"] });
    await expectError(run(visitor, handle), "NOT_FOUND");
    await expectError(run(classmate), "NOT_FOUND");
    expect(await pageWork(classmate, address)).toEqual([]);
    expect((await run(student.api)).files).toEqual(PROJECT.files);

    await student.api.profile.setHiddenSections({ sections: [] });
    await student.api.profile.setAudience({ audience: "ONLY_ME" });
    await expectError(run(classmate), "NOT_FOUND");
  });

  it("leaves others out while the deadline is moved, or once it is deleted", async () => {
    const student = await newStudent();
    const { task, work } = await handIn(student);
    await student.api.portfolio.add({ source: { submissionId: work.id } });
    const address = student.user.username;
    expect(await pageWork(classmate, address)).toMatchObject([{ owner: null }]);

    const move = (dueDate: Date | null) =>
      db.attachment.update({ where: { id: task.id }, data: { dueDate } });
    await move(new Date(Date.now() + DAY));
    expect(await pageWork(classmate, address)).toEqual([]);
    expect(await student.api.portfolio.work()).toMatchObject([
      { owner: { waitsFor: "DEADLINE", isGone: false } },
    ]);

    await move(null);
    await mentor.submissions.deleteSubmission({ submissionId: work.id });
    expect(await pageWork(classmate, address)).toEqual([]);
    expect(await student.api.portfolio.work()).toMatchObject([
      { owner: { isGone: true } },
    ]);
  });
});

describe("reporting work", () => {
  it("tells the staff of the college once a day", async () => {
    const student = await newStudent();
    const { id } = await student.api.portfolio.add({
      source: { project: PROJECT },
      title: "Sign in",
    });
    const handle = await openToAnyone(student);
    expect(await pageWork(visitor, handle)).toMatchObject([
      { kind: "RUN", isPage: true },
    ]);
    const heard = (userId: string) =>
      db.notification.findMany({
        where: { intendedForId: userId, message: { contains: "Sign in" } },
        select: { message: true, customLink: true },
      });
    const report = (address: string) =>
      visitor.portfolio.report({ address, id });
    await report(handle);
    await report(handle);
    expect(await heard(room.instructor.id)).toEqual([
      {
        message: `Work was reported: Please look at "Sign in" by ${student.user.name}`,
        customLink: `/u/${handle}`,
      },
    ]);
    expect(await heard(room.mentor.id)).toEqual([]);
    expect(await heard(student.user.id)).toEqual([]);

    await student.api.profile.setHiddenSections({ sections: ["projects"] });
    await expectError(report(handle), "NOT_FOUND");
    await expectError(report("nobody-here"), "NOT_FOUND");
  });
});

describe("taking work down", () => {
  it("is for staff of the college, with a reason the student reads", async () => {
    const student = await newStudent();
    const { id } = await student.api.portfolio.add({
      source: { project: PROJECT },
    });
    const address = student.user.username;
    const reason = "It asks for a password.";
    const take = (api: Api, why: string | null = reason, at = address) =>
      api.portfolio.setTakenDown({ address: at, id, reason: why });
    const elsewhere = await createClassroom();
    const [instructor, stranger] = await Promise.all([
      as(room.instructor),
      as(elsewhere.instructor),
    ]);
    for (const api of [student.api, classmate, mentor, stranger])
      await expectError(take(api), "NOT_FOUND");
    await expectDenied(take(visitor));
    await expectError(take(instructor, " "), "BAD_REQUEST");

    const handle = await openToAnyone(student);
    await take(instructor);
    for (const api of [visitor, classmate]) {
      expect(await pageWork(api, handle)).toEqual([]);
      await expectError(
        api.portfolio.run({ address: handle, id }),
        "NOT_FOUND",
      );
    }
    for (const api of [student.api, instructor])
      expect(await pageWork(api, handle)).toMatchObject([
        { id, takenDown: { at: expect.any(Date), reason } },
      ]);
    await student.api.portfolio.edit({ id, title: "Another title" });
    expect(await pageWork(visitor, handle)).toEqual([]);

    await take(instructor, null, handle);
    expect(await pageWork(visitor, handle)).toMatchObject([
      { id, takenDown: null },
    ]);
  });
});

describe("work that is not code", () => {
  it("can be a text", async () => {
    const student = await newStudent();
    const { portfolio } = student.api;
    const { id } = await portfolio.add({
      source: { text: "  Two stops before the sea.  " },
      title: "The last bus",
    });
    expect(await pageWork(classmate, student.user.username)).toMatchObject([
      { kind: "TEXT", text: "Two stops before the sea.", link: null },
    ]);
    await portfolio.edit({ id, text: "One stop before the sea." });
    expect(await portfolio.work()).toMatchObject([
      { text: "One stop before the sea." },
    ]);
    await expectError(
      portfolio.update({ id, project: PROJECT }),
      "BAD_REQUEST",
    );
    const other = await portfolio.add({ source: { project: PROJECT } });
    await expectError(
      portfolio.edit({ id: other.id, text: "Not a text" }),
      "BAD_REQUEST",
    );
    await portfolio.remove({ id });
    expect(await portfolio.work()).toHaveLength(1);
  });

  const upload = (student: Student, internalName: string, data = {}) =>
    db.file.create({
      data: {
        name: internalName,
        internalName,
        fileType: "OTHER",
        isUploaded: true,
        uploadedById: student.user.id,
        ...data,
      },
    });

  it("is opened: a picture, a PDF, a video or a link", async () => {
    const student = await newStudent();
    const { portfolio } = student.api;
    const add = (fileId: string) => portfolio.add({ source: { fileId } });
    const picture = await upload(student, `${uid()}.png`);
    const page = await upload(student, `${uid()}.PDF`);
    await add(picture.id);
    await add(page.id);
    await portfolio.add({ source: { link: "https://example.test/film" } });

    const [first, second, third] = await pageWork(
      classmate,
      student.user.username,
    );
    expect(first).toMatchObject({ kind: "PICTURE", picture: first?.link });
    expect(second).toMatchObject({
      kind: "PDF",
      picture: null,
      link: expect.stringContaining("response-content-type=application%2Fpdf"),
    });
    expect(third).toMatchObject({
      kind: "LINK",
      link: "https://example.test/film",
    });

    await db.file.update({
      where: { id: picture.id },
      data: { isArchived: true },
    });
    expect(await pageWork(classmate, student.user.username)).toHaveLength(2);
  });

  it("has to be the owner's own file, and one that browsers show", async () => {
    const [student, other] = await Promise.all([newStudent(), newStudent()]);
    const add = async (file: Promise<{ id: string }>) =>
      student.api.portfolio.add({ source: { fileId: (await file).id } });
    await expectError(add(upload(other, `${uid()}.png`)), "NOT_FOUND");
    await expectError(add(upload(student, `${uid()}.html`)), "BAD_REQUEST");
    await expectError(add(upload(student, `${uid()}.svg`)), "BAD_REQUEST");
    await expectError(
      add(upload(student, `${uid()}.png`, { isUploaded: false })),
      "NOT_FOUND",
    );
    await expect(
      student.api.portfolio.add({ source: { link: "javascript:alert(1)" } }),
    ).rejects.toThrow();
  });
});

describe("what stands behind the work", () => {
  it("tells a person's review from tests that all passed", async () => {
    const student = await newStudent();
    const { work } = await handIn(student, {}, {});
    await db.point.create({
      data: {
        submissionId: work.id,
        category: "TESTS",
        score: 9,
        maxScore: 10,
        source: "runner-orchestrator",
      },
    });
    const proof = async () =>
      (await student.api.portfolio.handIns()).find(
        (each) => each.submissionId === work.id,
      );
    expect(await proof()).toMatchObject({
      reviewedAt: null,
      testsPassed: false,
    });
    await db.point.updateMany({
      where: { submissionId: work.id },
      data: { score: 10 },
    });
    expect(await proof()).toMatchObject({
      reviewedAt: null,
      testsPassed: true,
    });
    await db.point.create({
      data: { submissionId: work.id, category: "OTHER", score: 5 },
    });
    expect(await proof()).toMatchObject({
      reviewedAt: expect.any(Date),
      testsPassed: true,
    });
  });

  it("stays private when the college says so", async () => {
    const student = await newStudent();
    const { task, work } = await handIn(student);
    const source = { submissionId: work.id };
    await student.api.portfolio.add({ source });
    const keep = (api: Api, staysPrivate = true) =>
      api.attachments.setStaysPrivate({ id: task.id, staysPrivate });
    await expectDenied(keep(student.api));
    await expectDenied(keep(mentor));

    await keep(await as(room.instructor));
    expect(await pageWork(classmate, student.user.username)).toEqual([]);
    expect(await student.api.portfolio.work()).toMatchObject([
      { owner: { waitsFor: "COLLEGE" } },
    ]);
  });
});

describe("the mentor's words", () => {
  it("show only when both agree, and only the text that was agreed to", async () => {
    const student = await newStudent();
    const { work } = await handIn(student);
    const { id } = await student.api.portfolio.add({
      source: { submissionId: work.id },
    });
    const words = async () =>
      (await pageWork(classmate, student.user.username))[0]?.feedback;
    const share = (api: Api, on = true) =>
      api.reviews.shareFeedback({ submissionId: work.id, share: on });

    await expectError(share(mentor), "BAD_REQUEST");
    await mentor.submissions.addOverallFeedback({
      submissionId: work.id,
      feedback: "Clean code.",
    });
    await expectDenied(share(student.api));
    await expectDenied(share(await as(room.otherMentor)));

    await student.api.portfolio.edit({ id, showsFeedback: true });
    expect(await words()).toBeNull();
    await share(mentor);
    expect(await words()).toEqual({
      text: "Clean code.",
      by: room.mentor.name,
    });
    await student.api.portfolio.edit({ id, showsFeedback: false });
    expect(await words()).toBeNull();

    await student.api.portfolio.edit({ id, showsFeedback: true });
    await mentor.reviews.updateReview({
      submissionId: work.id,
      feedback: "Please fix the search.",
    });
    expect(await words()).toBeNull();
    await share(mentor);
    await share(mentor, false);
    expect(await words()).toBeNull();
  });
});

describe("what is made from a page to pass on", () => {
  it("holds what visitors see, also when the owner makes it", async () => {
    const student = await newStudent();
    const address = student.user.username;
    await student.api.portfolio.add({ source: { project: PROJECT } });
    const made = (api: Api) => api.profile.toPassOn({ address });

    expect(await made(student.api)).toMatchObject({
      isOpen: false,
      isSelf: false,
      work: [{ owner: null }],
    });
    expect(await made(classmate)).toMatchObject({ work: [{}] });
    expect(await made(visitor)).toBeNull();

    await student.api.profile.setHiddenSections({ sections: ["projects"] });
    expect(await pageWork(student.api, address)).toHaveLength(1);
    expect(await made(student.api)).toMatchObject({ work: [] });
    expect(await made(mentor)).toMatchObject({ work: [] });

    const handle = await openToAnyone(student);
    expect(await visitor.profile.toPassOn({ address: handle })).toMatchObject({
      isOpen: true,
      work: [],
    });
  });
});

describe("the picture", () => {
  it("is taken when it is one, and cleaned up when replaced", async () => {
    const student = await newStudent();
    const { portfolio } = student.api;
    const { id } = await portfolio.add({ source: { project: PROJECT } });
    await expectError(
      portfolio.setPicture({
        id,
        picture: Buffer.from("<svg onload=x>").toString("base64"),
      }),
      "BAD_REQUEST",
    );

    const pictures = () =>
      [...storedObjects.keys()].filter((key) => key.startsWith("WORK/"));
    const before = new Set(pictures());
    const added = () => pictures().filter((key) => !before.has(key));
    await portfolio.setPicture({ id, picture: PNG });
    const [first] = added();
    expect((await portfolio.work())[0]?.picture).toContain(first);
    expect((await pageWork(classmate, student.user.username))[0]).toMatchObject(
      { picture: expect.stringContaining("X-Amz-Expires=7200") },
    );

    await portfolio.setPicture({ id, picture: PNG });
    expect(added()).toHaveLength(1);
    expect(added()).not.toContain(first);
    await portfolio.remove({ id });
    expect(added()).toEqual([]);
  });
});
