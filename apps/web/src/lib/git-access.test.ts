import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@tutly/db";

import { assignmentRepoAccess, submissionRepoAccess } from "./git-access";
import { extractZip } from "./git-operations";
import { encodeRepoPath, isGitMetadataPath } from "./git-paths";

const viewer = (username: string, role: string) => ({ username, role });

function makeDb(enrolled: string[], courseId: string | null = "course-1") {
  return {
    enrolledUsers: {
      findFirst: vi.fn(({ where }: { where: { username: string } }) =>
        Promise.resolve(
          enrolled.includes(where.username) ? { id: "enrolment" } : null,
        ),
      ),
    },
    attachment: {
      findUnique: vi
        .fn()
        .mockResolvedValue({ gitTemplateRepo: "org/template", courseId }),
    },
    submission: {
      findUnique: vi.fn().mockResolvedValue({
        gitRepoPath: "stu/repo",
        enrolledUser: { username: "STU", mentorUsername: "MEN" },
        assignment: { courseId },
      }),
    },
  } as unknown as Db;
}

const access = (read: boolean, write: boolean) =>
  expect.objectContaining({ canRead: read, canWrite: write }) as unknown;

describe("submissionRepoAccess", () => {
  const everyone = ["STU", "MEN", "PEER", "OTHER", "INS"];

  it.each([
    ["STU", "STUDENT", true, true],
    ["MEN", "MENTOR", true, true],
    ["INS", "INSTRUCTOR", true, false],
    ["PEER", "STUDENT", false, false],
    ["OTHER", "MENTOR", false, false],
  ])("%s (%s): read %s, write %s", async (username, role, read, write) => {
    expect(
      await submissionRepoAccess(makeDb(everyone), viewer(username, role), "s"),
    ).toEqual(access(read, write));
  });

  it("needs teachers to be enrolled in a course", async () => {
    const teacher = viewer("INS", "INSTRUCTOR");
    expect(await submissionRepoAccess(makeDb([]), teacher, "s")).toEqual(
      access(false, false),
    );
    expect(
      await submissionRepoAccess(makeDb(["INS"], null), teacher, "s"),
    ).toEqual(access(false, false));
  });
});

describe("assignmentRepoAccess", () => {
  it.each([
    ["STU", "STUDENT", true, false],
    ["INS", "INSTRUCTOR", true, true],
    ["OUT", "INSTRUCTOR", false, false],
  ])("%s (%s): read %s, write %s", async (username, role, read, write) => {
    expect(
      await assignmentRepoAccess(
        makeDb(["STU", "INS"]),
        viewer(username, role),
        "a",
      ),
    ).toEqual(access(read, write));
  });

  it("needs a course", async () => {
    expect(
      await assignmentRepoAccess(
        makeDb(["STU"], null),
        viewer("STU", "STUDENT"),
        "a",
      ),
    ).toBeNull();
  });
});

describe("repository paths", () => {
  it("encodes each segment", () => {
    expect(encodeRepoPath("src/a b.ts")).toBe("src/a%20b.ts");
    expect(encodeRepoPath("")).toBe("");
    expect(encodeRepoPath(".github/..notes/a..b")).toBe(".github/..notes/a..b");
  });

  it.each(["..", "../x", "a/../b", "a/./b", "a/.."])("refuses %s", (value) => {
    expect(() => encodeRepoPath(value)).toThrow("Invalid path");
  });

  it("recognises repository metadata", () => {
    for (const value of [".git", ".git/config", "a/.GIT/x", "a\\.git\\x"]) {
      expect(isGitMetadataPath(value), value).toBe(true);
    }
    for (const value of [".gitignore", ".github/x", "git/config", "a.git/x"]) {
      expect(isGitMetadataPath(value), value).toBe(false);
    }
  });
});

describe("extractZip", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(
      dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
    );
  });

  it("unpacks project files and leaves the clone's metadata alone", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "extract-"));
    dirs.push(dir);
    await mkdir(path.join(dir, ".git"));
    await writeFile(path.join(dir, ".git/config"), "original");

    const zip = new AdmZip();
    zip.addFile("src/index.js", Buffer.from("code"));
    zip.addFile(".gitignore", Buffer.from("dist"));
    zip.addFile(".git/config", Buffer.from("replaced"));
    await extractZip(zip.toBuffer(), dir);

    const read = (name: string) => readFile(path.join(dir, name), "utf8");
    expect(await read("src/index.js")).toBe("code");
    expect(await read(".gitignore")).toBe("dist");
    expect(await read(".git/config")).toBe("original");
  });

  it("refuses very large archives", async () => {
    const zip = new AdmZip();
    zip.addFile("big", Buffer.alloc(201 * 1024 * 1024));
    await expect(extractZip(zip.toBuffer(), "/nonexistent")).rejects.toThrow(
      "Archive is too large",
    );
  });
});
