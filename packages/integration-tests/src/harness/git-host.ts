import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import path from "node:path";
import { inject, onTestFinished } from "vitest";

import { fakeService, GIT_HOST } from "./services";

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", stdio: "pipe" }).trim();

/**
 * Repositories on disk behind the git host's address. Clones and pushes are the
 * real thing; only the host's own API is faked.
 */
export function startGitHost(templateFiles: Record<string, string>) {
  const root = mkdtempSync(path.join(inject("storageDir"), "git-"));
  const { host } = new URL(GIT_HOST);
  const credentials = `admin:${process.env.GITEA_ADMIN_TOKEN}@`;
  writeFileSync(
    path.join(root, ".gitconfig"),
    [
      `[url "file://${root}/"]`,
      `insteadOf = http://${credentials}${host}/`,
      `insteadOf = http://${host}/`,
      "[user]",
      "name = Template",
      "email = template@example.test",
      "[init]",
      "defaultBranch = main",
    ].join("\n"),
  );
  const { HOME } = process.env;
  process.env.HOME = root;
  onTestFinished(() => void (process.env.HOME = HOME));

  const locate = (repo: string) => path.join(root, `${repo}.git`);

  const createRepo = (repo: string, files: Record<string, string>) => {
    const work = mkdtempSync(path.join(root, "work-"));
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(work, name)), { recursive: true });
      writeFileSync(path.join(work, name), content);
    }
    git("-C", work, "init", "--quiet");
    git("-C", work, "add", "-A");
    git("-C", work, "commit", "--quiet", "-m", "Start");
    git("clone", "--quiet", "--bare", work, locate(repo));
  };

  const calls = fakeService(GIT_HOST, async (request) => {
    const { pathname } = new URL(request.url);
    const parts = pathname
      .replace("/api/v1/", "")
      .split("/")
      .map(decodeURIComponent);
    if (request.method === "POST" && parts[2] === "repos") {
      const { name } = (await request.json()) as { name: string };
      createRepo(`${parts[1]}/${name}`, templateFiles);
      return Response.json({ id: 1 }, { status: 201 });
    }
    if (request.method === "POST" && parts[3] === "generate") {
      const to = (await request.json()) as { owner: string; name: string };
      const from = locate(`${parts[1]}/${parts[2]}`);
      git("clone", "--quiet", "--bare", from, locate(`${to.owner}/${to.name}`));
      return Response.json({ id: 2 }, { status: 201 });
    }
    if (request.method === "GET" && parts[2] === "teams") {
      return Response.json([{ id: 1, name: "members" }]);
    }
    if (parts[0] === "repos") return new Response(null, { status: 404 });
    return Response.json({ id: 1 });
  });

  return {
    calls,
    exists: (repo: string) => existsSync(locate(repo)),
    readFile: (repo: string, file: string) =>
      git("--git-dir", locate(repo), "show", `main:${file}`),
    listFiles: (repo: string) =>
      git(
        "--git-dir",
        locate(repo),
        "ls-tree",
        "-r",
        "--name-only",
        "main",
      ).split("\n"),
  };
}
