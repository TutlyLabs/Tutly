import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import {
  createAssignment,
  createClass,
  createClassroom,
  createCourse,
  createOrganization,
  createUser,
  uid,
} from "./harness/factories";
import { as } from "./harness/session";

let room: Classroom;
let student: Api;

beforeEach(async () => {
  room = await createClassroom();
  student = await as(room.student);
});

describe("notes", () => {
  const save = (
    user: TestUser,
    note: { description?: string; json?: string; tags?: string[] },
    category: "CLASS" | "ASSIGNMENT" = "CLASS",
  ) =>
    db.notes.create({
      data: {
        userId: user.id,
        objectId: uid(),
        category,
        description: note.description,
        descriptionJson: note.json ? { text: note.json } : undefined,
        tags: note.tags ?? [],
      },
    });

  it("are found by text, formatted text and tag", async () => {
    const plain = await save(room.student, { description: "Hash joins" });
    const rich = await save(room.student, { json: "Merge JOINS" });
    const tagged = await save(room.student, { tags: ["joins", "exam"] });
    await save(room.student, { description: "Indexes" }, "ASSIGNMENT");
    await save(room.classmate, { description: "Someone else's joins" });

    const ids = async (input: Parameters<typeof student.notes.listNotes>[0]) =>
      (await student.notes.listNotes(input)).items.map(({ id }) => id).sort();
    expect(await ids({ search: "joins" })).toEqual(
      [plain.id, rich.id, tagged.id].sort(),
    );
    expect(await ids({ tags: ["joins", "exam"] })).toEqual([tagged.id]);
    expect(await ids({ tags: ["joins", "missing"] })).toEqual([]);

    const page = await student.notes.listNotes({ category: "CLASS", limit: 2 });
    expect(page).toMatchObject({ total: 3, totalPages: 2 });
    expect(page.items).toHaveLength(2);
    expect(page.tags).toEqual(["exam", "joins"]);
    expect([...page.categories].sort()).toEqual(["ASSIGNMENT", "CLASS"]);
  });
});

describe("what a note or a bookmark belongs to", () => {
  it("is named with its class and course", async () => {
    const { cls, assignment, course } = room;
    const question = await db.doubt.create({
      data: {
        userId: room.student.id,
        courseId: course.id,
        description: "Why does it wait?",
      },
    });
    const saved = [
      { category: "CLASS", objectId: cls.id },
      { category: "ASSIGNMENT", objectId: assignment.id },
      { category: "DOUBT", objectId: question.id },
      { category: "CLASS", objectId: uid() },
    ] as const;
    await db.bookMarks.createMany({
      data: saved.map((one) => ({ ...one, userId: room.student.id })),
    });
    const { items, counts } = await student.bookmarks.listBookmarks({});
    const place = { course: { id: course.id, title: course.title } };
    const placeOf = (id: string) =>
      items.find(({ objectId }) => objectId === id)?.place;
    expect(placeOf(cls.id)).toEqual({
      ...place,
      title: cls.title,
      number: 1,
      classId: cls.id,
    });
    expect(placeOf(assignment.id)).toEqual({
      ...place,
      title: assignment.title,
      number: 1,
      classId: cls.id,
    });
    expect(placeOf(question.id)).toMatchObject({
      ...place,
      title: "Why does it wait?",
      number: null,
    });
    expect(placeOf(saved[3].objectId)).toBeNull();
    expect(counts).toContainEqual({ category: "CLASS", count: 2 });
  });

  it("stays unknown outside the own courses", async () => {
    const other = await createClassroom();
    await student.bookmarks.toggleBookmark({
      category: "CLASS",
      objectId: other.cls.id,
    });
    const { items } = await student.bookmarks.listBookmarks({});
    expect(items).toMatchObject([{ objectId: other.cls.id, place: null }]);
  });

  it("can be searched, without finding the names of the format", async () => {
    await db.notes.create({
      data: {
        userId: room.student.id,
        objectId: room.cls.id,
        category: "CLASS",
        descriptionJson: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Hash " },
                { type: "text", text: "joins", marks: [{ type: "bold" }] },
              ],
            },
          ],
        },
      },
    });
    const found = async (search: string) =>
      (await student.notes.listNotes({ search })).total;
    expect(await found("hash joins")).toBe(1);
    expect(await found(room.cls.title.toUpperCase())).toBe(1);
    expect(await found("paragraph")).toBe(0);
  });
});

describe("bookmarks", () => {
  it("are paged per category and counted together", async () => {
    await db.bookMarks.createMany({
      data: (["CLASS", "CLASS", "ASSIGNMENT"] as const).map((category) => ({
        userId: room.student.id,
        objectId: uid(),
        category,
      })),
    });
    const page = await student.bookmarks.listBookmarks({
      category: "CLASS",
      limit: 1,
    });
    expect(page).toMatchObject({ total: 2, totalPages: 2, saved: 3 });
    expect(page.items).toHaveLength(1);
  });
});

describe("everything that is saved", () => {
  const text = (words: string, more: object[] = []) => ({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: words }] },
      ...more,
    ],
  });
  const noteOn = (objectId: string, descriptionJson: object, tags = ["exam"]) =>
    student.notes.updateNote({
      category: "CLASS",
      objectId,
      description: null,
      descriptionJson,
      tags,
    });
  const mark = (objectId: string, category: "CLASS" | "ASSIGNMENT" = "CLASS") =>
    student.bookmarks.toggleBookmark({ category, objectId });

  it("is one list, and a class with a note and a bookmark is one row", async () => {
    const second = await createClass(room.course, { title: "Sound" });
    await mark(room.assignment.id, "ASSIGNMENT");
    await mark(second.id);
    await noteOn(room.cls.id, text("Waves need something to travel in"));
    await mark(room.cls.id);
    const list = await student.saved.list({});
    expect(list.items.map(({ objectId }) => objectId)).toEqual([
      room.cls.id,
      second.id,
      room.assignment.id,
    ]);
    expect(list).toMatchObject({
      total: 3,
      counts: { all: 3, notes: 1, bookmarks: 3 },
      courses: [{ id: room.course.id }],
      tags: [{ tag: "exam", count: 1 }],
    });
    expect(list.items[0]).toMatchObject({ note: { tags: ["exam"] } });
    expect(list.items[0]?.savedAt).toBeInstanceOf(Date);
    expect(list.items[1]).toMatchObject({
      note: null,
      place: { title: "Sound" },
    });

    const tab = async (name: "notes" | "bookmarks") =>
      (await student.saved.list({ tab: name })).total;
    expect(await tab("notes")).toBe(1);
    expect(await tab("bookmarks")).toBe(3);
    expect((await student.saved.list({ limit: 1 })).total).toBe(3);
  });

  it("is found by name, words, tag and the name of a file", async () => {
    const file = { type: "noteFile", attrs: { name: "water-cycle.pdf" } };
    await noteOn(room.cls.id, text("Clouds are small drops", [file]), ["rain"]);
    const other = await createClass(await createCourse(room.instructor), {
      title: "Secret plans",
    });
    await mark(other.id);
    const found = async (search: string) =>
      (await student.saved.list({ search })).total;
    expect(await found("SMALL drops")).toBe(1);
    expect(await found(room.cls.title)).toBe(1);
    expect(await found("rain")).toBe(1);
    expect(await found("cycle.pdf")).toBe(1);
    expect(await found("noteFile")).toBe(0);
    // Its name belongs to a course the student is not in.
    expect(await found("secret")).toBe(0);
    const { items } = await student.saved.list({ tab: "bookmarks" });
    expect(items).toMatchObject([{ objectId: other.id, place: null }]);
    expect((await student.saved.list({ courseId: room.course.id })).total).toBe(
      1,
    );
  });

  it("changes tags without touching the text or the order", async () => {
    await noteOn(room.cls.id, text("First"));
    const before = (await student.saved.list({})).items[0]!.note!;
    await student.saved.setTags({
      objectId: room.cls.id,
      tags: ["a", "b", "a"],
    });
    const after = (await student.saved.list({ tags: ["b"] })).items[0]!.note!;
    expect(after).toEqual({ ...before, tags: ["a", "b"] });
    const classmate = await as(room.classmate);
    await expectDenied(
      classmate.saved.setTags({ objectId: room.cls.id, tags: [] }),
    );
  });
});

describe("a note that is saved without its tags", () => {
  const write = (descriptionJson: object | null, tags?: string[]) =>
    student.notes.updateNote({
      category: "CLASS",
      objectId: room.cls.id,
      description: null,
      descriptionJson,
      tags,
    });
  const doc = { type: "doc", content: [{ type: "text", text: "Waves" }] };
  const saved = async () => (await student.saved.list({ tab: "notes" })).items;

  it("keeps the ones that were added meanwhile", async () => {
    await write(doc);
    await student.saved.setTags({ objectId: room.cls.id, tags: ["exam"] });
    await write({ ...doc, content: [{ type: "text", text: "Sound" }] });
    expect(await saved()).toMatchObject([{ note: { tags: ["exam"] } }]);
    await write(null);
    expect(await saved()).toMatchObject([
      { note: { tags: ["exam"], descriptionJson: null } },
    ]);
  });

  it("goes when it is emptied and has none", async () => {
    await write(doc);
    await write(null);
    expect(await saved()).toEqual([]);
  });
});

describe("coding profiles", () => {
  const link = (user: TestUser, handles: Record<string, string>) =>
    db.user.update({
      where: { id: user.id },
      data: {
        isProfilePublic: true,
        profile: {
          upsert: {
            create: { professionalProfiles: handles },
            update: { professionalProfiles: handles },
          },
        },
      },
    });
  const visibleTo = async (user: TestUser) =>
    (
      await (await as(user)).codingPlatforms.listCodingProfiles({ limit: 100 })
    ).items.map((profile) => profile.user.username);

  it("are shown to the same mentor's group, and to staff of the organisation", async () => {
    await link(room.student, { leetcode: "one" });
    await link(room.mentor, { leetcode: "two", codeforces: "three" });
    await link(room.classmate, { codechef: "four" });
    await link(await createUser(await createOrganization()), { leetcode: "x" });

    const group = [room.mentor.username, room.student.username];
    expect(await visibleTo(room.student)).toEqual(group);
    expect(await visibleTo(room.mentor)).toEqual(group);
    expect((await visibleTo(room.instructor)).sort()).toEqual(
      [...group, room.classmate.username].sort(),
    );
  });

  it("leave out private profiles, blank handles and other links", async () => {
    await link(room.mentor, { leetcode: "", linkedin: "someone" });
    await link(room.student, { leetcode: "one" });
    await db.user.update({
      where: { id: room.student.id },
      data: { isProfilePublic: false },
    });
    expect(await visibleTo(room.student)).toEqual([]);
    expect(await visibleTo(room.instructor)).toEqual([room.student.username]);
  });
});

describe("files", () => {
  it("are paged per type, without archived files and those of others", async () => {
    const file = (user: TestUser, data: object = {}) => ({
      name: "notes.pdf",
      internalName: uid(),
      uploadedById: user.id,
      ...data,
    });
    await db.file.createMany({
      data: [
        file(room.student),
        file(room.student, { fileType: "NOTES" }),
        file(room.student, { fileType: "NOTES" }),
        file(room.student, { isArchived: true }),
        file(room.classmate),
      ],
    });
    expect(await student.drive.listFiles({})).toMatchObject({ total: 3 });
    const page = await student.drive.listFiles({ fileType: "NOTES", limit: 1 });
    expect(page).toMatchObject({ total: 2, totalPages: 2 });
    expect(page.items).toHaveLength(1);
    expect(page.counts).toHaveLength(2);
    expect(page.counts).toContainEqual({ fileType: "NOTES", count: 2 });
  });

  it("come back after a deletion, but only for the one who deleted", async () => {
    const { id } = await db.file.create({
      data: {
        name: "notes.pdf",
        internalName: uid(),
        uploadedById: room.student.id,
      },
    });
    const total = async () => (await student.drive.listFiles({})).total;
    await student.fileupload.archiveFile({ fileId: id, reason: "" });
    expect(await total()).toBe(0);
    const classmate = await as(room.classmate);
    await expectDenied(classmate.drive.restoreFile({ fileId: id }));
    await student.drive.restoreFile({ fileId: id });
    expect(await total()).toBe(1);

    // Staff took it away: that is not for the owner to undo.
    const instructor = await as(room.instructor);
    await instructor.fileupload.archiveFile({ fileId: id, reason: "Not ours" });
    await expectDenied(student.drive.restoreFile({ fileId: id }));
  });
});

describe("search", () => {
  it("finds assignments linked only through a class, not in other courses", async () => {
    const found = await createAssignment(room.cls, {
      title: "Window functions",
      courseId: null,
    });
    const elsewhere = await createClass(await createCourse(room.instructor));
    await createAssignment(elsewhere, { title: "Window frames" });
    const { assignments } = await student.search.globalSearch({
      query: "window",
    });
    expect(assignments).toMatchObject([{ id: found.id }]);
  });

  it("finds people when only people are asked for", async () => {
    const query = room.student.username.toLowerCase();
    const input = { query, categories: ["users" as const] };
    const { users } = await (
      await as(room.instructor)
    ).search.globalSearch(input);
    expect(users).toMatchObject([{ username: room.student.username }]);
    expect((await student.search.globalSearch(input)).users).toEqual([]);
  });
});
