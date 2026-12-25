import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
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
