import { NextRequest } from "next/server";
import * as proxyRoute from "@/app/api/git/[...path]/route";
import * as createRoute from "@/app/api/git/create/route";
import * as uploadRoute from "@/app/api/git/upload/route";
import AdmZip from "adm-zip";
import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import {
  createAssignment,
  createClassroom,
  setPassword,
} from "./harness/factories";
import { startGitHost } from "./harness/git-host";
import { fakeService, GIT_HOST } from "./harness/services";
import { Browser } from "./harness/session";

const PASSWORD = "correct-horse-battery";

const TEMPLATE = {
  "index.html": "<h1>Start here</h1>",
  "tests/check.js": "original test",
  ".tutly/config.yaml": 'readonly:\n  - "tests/**/*"\n',
};

let room: Classroom;
let host: ReturnType<typeof startGitHost>;
let assignmentId: string;
let instructor: Browser;
let student: Browser;

const signedIn = async (user: TestUser) => {
  await setPassword(user, PASSWORD);
  const browser = new Browser();
  await browser.signIn(user.username, PASSWORD);
  return browser;
};

beforeEach(async () => {
  host = startGitHost(TEMPLATE);
  room = await createClassroom();
  const assignment = await createAssignment(room.cls, {
    submissionMode: "GIT",
  });
  assignmentId = assignment.id;
  [instructor, student] = await Promise.all([
    signedIn(room.instructor),
    signedIn(room.student),
  ]);
});

const createRepository = async (
  browser: Browser,
  type: "TEMPLATE" | "SUBMISSION",
) => {
  const response = await browser.call(createRoute, "/api/git/create", {
    type,
    assignmentId,
  });
  return {
    status: response.status,
    body: (await response.json()) as { repoUrl: string; submissionId: string },
  };
};

const upload = async (
  browser: Browser,
  files: Record<string, string>,
  action: "SUBMIT" | "SAVE" = "SUBMIT",
) => {
  const zip = new AdmZip();
  for (const [name, content] of Object.entries(files)) {
    zip.addFile(name, Buffer.from(content));
  }
  const form = new FormData();
  form.set("assignmentId", assignmentId);
  form.set("action", action);
  form.set("file", new File([new Uint8Array(zip.toBuffer())], "work.zip"));
  return (await browser.call(uploadRoute, "/api/git/upload", form)).status;
};

const findSubmission = () =>
  db.submission.findFirstOrThrow({ where: { attachmentId: assignmentId } });

const start = async () => {
  await createRepository(instructor, "TEMPLATE");
  await createRepository(student, "SUBMISSION");
  const { gitRepoPath } = await findSubmission();
  return gitRepoPath!;
};

describe("git repositories", () => {
  it("are created from the assignment's template", async () => {
    expect((await createRepository(instructor, "TEMPLATE")).status).toBe(200);
    const { gitTemplateRepo } = await db.attachment.findUniqueOrThrow({
      where: { id: assignmentId },
    });
    expect(host.exists(gitTemplateRepo!)).toBe(true);

    expect((await createRepository(student, "SUBMISSION")).status).toBe(200);
    const submission = await findSubmission();
    expect(submission).toMatchObject({
      status: "IN_PROGRESS",
      enrolledUserId: room.enrollment.id,
    });
    expect(submission.gitRepoPath).not.toBe(gitTemplateRepo);
    expect(host.readFile(submission.gitRepoPath!, "index.html")).toBe(
      TEMPLATE["index.html"],
    );
  });

  it("are reused when the student asks again", async () => {
    await start();
    const first = await findSubmission();
    const again = await createRepository(student, "SUBMISSION");
    expect(again.body.submissionId).toBe(first.id);
    expect(
      await db.submission.count({ where: { attachmentId: assignmentId } }),
    ).toBe(1);
  });

  it("need a template, and the right person to create it", async () => {
    expect((await createRepository(student, "SUBMISSION")).status).toBe(400);
    expect((await createRepository(student, "TEMPLATE")).status).toBe(403);
    expect(await findTemplate()).toBeNull();

    await createRepository(instructor, "TEMPLATE");
    const outsider = await signedIn(room.outsider);
    expect((await createRepository(outsider, "SUBMISSION")).status).toBe(403);
    expect((await createRepository(new Browser(), "SUBMISSION")).status).toBe(
      401,
    );
    expect(
      await db.submission.count({ where: { attachmentId: assignmentId } }),
    ).toBe(0);
  });

  const findTemplate = async () =>
    (await db.attachment.findUniqueOrThrow({ where: { id: assignmentId } }))
      .gitTemplateRepo;
});

describe("uploading git work", () => {
  const work = { ...TEMPLATE, "index.html": "<h1>Mine</h1>" };

  it("pushes the files and submits the work", async () => {
    const repo = await start();
    expect(await upload(student, { ...work, "style.css": "h1 {}" })).toBe(200);
    expect(host.readFile(repo, "index.html")).toBe("<h1>Mine</h1>");
    expect(host.listFiles(repo)).toContain("style.css");
    expect(await findSubmission()).toMatchObject({ status: "SUBMITTED" });
  });

  it("can save without submitting, and removes deleted files", async () => {
    const repo = await start();
    await upload(student, { ...work, "draft.css": "h1 {}" }, "SAVE");
    expect(host.listFiles(repo)).toContain("draft.css");
    await upload(student, work, "SAVE");
    expect(host.listFiles(repo)).not.toContain("draft.css");
    expect(await findSubmission()).toMatchObject({ status: "IN_PROGRESS" });
  });

  it("is closed once the work is submitted", async () => {
    const repo = await start();
    await upload(student, work);
    expect(await upload(student, { ...work, "index.html": "late" })).toBe(403);
    expect(host.readFile(repo, "index.html")).toBe("<h1>Mine</h1>");
  });

  it("keeps the protected files of the assignment", async () => {
    const repo = await start();
    const status = await upload(student, { ...work, "tests/check.js": "pass" });
    expect(status).toBeGreaterThanOrEqual(400);
    expect(host.readFile(repo, "tests/check.js")).toBe("original test");
    expect(host.readFile(repo, "index.html")).toBe(TEMPLATE["index.html"]);
    expect(await findSubmission()).toMatchObject({ status: "IN_PROGRESS" });

    expect(await upload(student, work)).toBe(200);
  });

  it("is refused for people outside the course", async () => {
    await start();
    expect(await upload(await signedIn(room.outsider), work)).toBe(403);
    expect(await upload(new Browser(), work)).toBe(401);
  });
});

describe("the git address in the app", () => {
  const request = (url: string, service = "git-upload-pack") => {
    const { username, password, pathname } = new URL(url);
    const target = `http://localhost:3000${pathname}/info/refs?service=${service}`;
    return proxyRoute.GET(
      new NextRequest(target, {
        headers: username
          ? {
              authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`,
            }
          : {},
      }),
      {
        params: Promise.resolve({
          path: [...pathname.split("/").slice(3), "info", "refs"],
        }),
      },
    );
  };

  it("passes git traffic on without revealing the host's own token", async () => {
    const repo = await start();
    const { body } = await createRepository(student, "SUBMISSION");
    const calls = fakeService(GIT_HOST, () => new Response("refs"));

    const response = await request(body.repoUrl);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("refs");
    expect(calls.map(({ url }) => url)).toEqual([
      `${GIT_HOST}/${repo}.git/info/refs?service=git-upload-pack`,
    ]);
    expect(calls[0]?.headers.get("authorization")).toBe(
      `token ${process.env.GITEA_ADMIN_TOKEN}`,
    );
    expect(JSON.stringify([...response.headers])).not.toContain(
      process.env.GITEA_ADMIN_TOKEN,
    );
  });

  it("asks for credentials and checks them", async () => {
    await start();
    const { body } = await createRepository(student, "SUBMISSION");
    const calls = fakeService(GIT_HOST);
    const withoutLogin = new URL(body.repoUrl);
    withoutLogin.username = "";
    withoutLogin.password = "";
    const response = await request(withoutLogin.toString());
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain("Basic");

    const wrong = new URL(body.repoUrl);
    wrong.password = "not-a-session";
    expect((await request(wrong.toString())).status).toBe(401);
    expect(calls).toHaveLength(0);
  });
});
