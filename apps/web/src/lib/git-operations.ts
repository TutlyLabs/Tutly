import { env } from "process";
import AdmZip from "adm-zip";
import { simpleGit } from "simple-git";
import tmp from "tmp";
import { promises as fs } from "fs";
import path from "path";
import yaml from "js-yaml";
import { minimatch } from "minimatch";

import { createLogger } from "@tutly/logger";

import { isGitMetadataPath } from "./git-paths";

const logger = createLogger("web:git");

const GITEA_API_URL = env.GITEA_API_URL;
const GITEA_ADMIN_TOKEN = env.GITEA_ADMIN_TOKEN;
const GITEA_ADMIN_USER = env.GITEA_ADMIN_USER || "admin";

if (!GITEA_API_URL || !GITEA_ADMIN_TOKEN) {
  logger.warn("gitea is not configured");
}

/** Stops a git command after this long without output. */
const GIT_IDLE_TIMEOUT = { block: 60_000 };

/**
 * Clears the working directory while preserving the .git folder
 * This ensures that file deletions are properly detected
 */
async function clearWorkingDirectory(workDir: string): Promise<void> {
  const entries = await fs.readdir(workDir);

  for (const entry of entries) {
    // Skip .git directory
    if (entry === ".git") {
      continue;
    }

    const fullPath = path.join(workDir, entry);
    const stat = await fs.stat(fullPath);

    if (stat.isDirectory()) {
      await fs.rm(fullPath, { recursive: true, force: true });
    } else {
      await fs.unlink(fullPath);
    }
  }
}

const MAX_ENTRIES = 10_000;
const MAX_UNPACKED_BYTES = 200 * 1024 * 1024;

/**
 * Extracts a zip buffer to the target directory
 */
export async function extractZip(
  zipBuffer: Buffer,
  targetDir: string,
): Promise<void> {
  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();
  const unpacked = entries.reduce((sum, entry) => sum + entry.header.size, 0);
  if (entries.length > MAX_ENTRIES || unpacked > MAX_UNPACKED_BYTES) {
    throw new Error("Archive is too large");
  }
  for (const entry of entries) {
    if (isGitMetadataPath(entry.entryName)) zip.deleteEntry(entry);
  }
  zip.extractAllTo(targetDir, true);
}

function withoutToken(message: string): string {
  return GITEA_ADMIN_TOKEN
    ? message.replaceAll(GITEA_ADMIN_TOKEN, "[redacted]")
    : message;
}

/**
 * Constructs an authenticated Gitea URL for git operations
 */
function getAuthenticatedGitUrl(owner: string, repo: string): string {
  if (!GITEA_API_URL || !GITEA_ADMIN_TOKEN) {
    throw new Error("GITEA_API_URL or GITEA_ADMIN_TOKEN is not configured");
  }

  // Parse the API URL to get the host
  const url = new URL(GITEA_API_URL);
  const host = url.host; // e.g., "localhost:3000"
  const protocol = url.protocol.replace(":", ""); // e.g., "http"

  // Construct authenticated URL: http://username:token@host/owner/repo.git
  return `${protocol}://${GITEA_ADMIN_USER}:${GITEA_ADMIN_TOKEN}@${host}/${owner}/${repo}.git`;
}

/**
 * Commits and pushes a zip file to a git repository
 */
export async function commitAndPushZip(
  zipBuffer: Buffer,
  owner: string,
  repo: string,
  message: string,
  author: { name: string; email: string },
  options?: { checkReadonly?: boolean },
): Promise<{ success: true; filesProcessed: number }> {
  const tmpDir = tmp.dirSync({ unsafeCleanup: true });
  const workDir = tmpDir.name;

  try {
    const remoteUrl = getAuthenticatedGitUrl(owner, repo);

    // Clone repository
    const git = simpleGit({ timeout: GIT_IDLE_TIMEOUT });
    await git.clone(remoteUrl, workDir, ["--depth", "1", "--branch", "main"]);

    // Read config for readonly check BEFORE clearing directory
    let readonlyPatterns: string[] = [];
    if (options?.checkReadonly) {
      try {
        const configPath = path.join(workDir, ".tutly", "config.yaml");
        if (
          await fs
            .stat(configPath)
            .then(() => true)
            .catch(() => false)
        ) {
          const configContent = await fs.readFile(configPath, "utf-8");
          const config = yaml.load(configContent) as any;
          if (config && Array.isArray(config.readonly)) {
            readonlyPatterns = config.readonly;
          }
        }
      } catch (e) {
        logger.warn(
          { err: e, owner, repo },
          "failed to read config for readonly check",
        );
      }
    }

    // Clear working directory (preserving .git) to detect deletions
    await clearWorkingDirectory(workDir);

    // Extract zip over the cleaned repository
    await extractZip(zipBuffer, workDir);

    const gitRepo = simpleGit(workDir, { timeout: GIT_IDLE_TIMEOUT });

    // Configure git author
    await gitRepo.addConfig("user.name", author.name, false, "local");
    await gitRepo.addConfig("user.email", author.email, false, "local");

    // Stage all changes (additions, modifications, deletions)
    await gitRepo.add("-A");

    const status = await gitRepo.status();

    // Check for readonly violations
    if (options?.checkReadonly && readonlyPatterns.length > 0) {
      const changedFiles = [
        ...status.modified,
        ...status.deleted,
        ...status.created,
        ...status.renamed.map((r) => r.to),
      ];

      for (const file of changedFiles) {
        for (const pattern of readonlyPatterns) {
          if (minimatch(file, pattern)) {
            throw new Error(
              `Security Violation: Cannot modify readonly file '${file}' (matches '${pattern}').`,
            );
          }
        }
      }
    }

    if (status.files.length === 0) {
      return { success: true, filesProcessed: 0 };
    }

    await gitRepo.commit(message, {
      "--author": `${author.name} <${author.email}>`,
    });

    await gitRepo.push("origin", "main");

    return {
      success: true,
      filesProcessed: status.files.length,
    };
  } catch (error) {
    const message = withoutToken(
      error instanceof Error ? error.message : "Unknown error",
    );
    logger.error({ detail: message, owner, repo }, "git operation failed");
    throw new Error(`Failed to commit and push: ${message}`);
  } finally {
    try {
      tmpDir.removeCallback();
    } catch (cleanupError) {
      logger.warn(
        { err: cleanupError },
        "failed to remove temporary directory",
      );
    }
  }
}
