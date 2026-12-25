import { createLogger } from "@tutly/logger";
import { env } from "process";

import { createOutboundFetch } from "@tutly/api/lib/outbound";

import { encodeRepoPath } from "./git-paths";

const fetch = createOutboundFetch({
  service: "The code repository service",
  timeoutMs: 30_000,
});

const GITEA_API_URL = env.GITEA_API_URL;
const GITEA_ADMIN_TOKEN = env.GITEA_ADMIN_TOKEN;

const logger = createLogger("web:gitea");

const upstreamFailure = (
  message: string,
  status: number,
  detail: string,
  fields: Record<string, unknown>,
) => logger.error({ ...fields, status, detail: detail.slice(0, 300) }, message);

if (!GITEA_API_URL || !GITEA_ADMIN_TOKEN) {
  logger.warn("gitea is not configured");
}

export const giteaClient = {
  async createRepo(
    owner: string,
    name: string,
    isPrivate = true,
    isTemplate = false,
  ) {
    // Determine if the owner is an Organization or a User to select the correct API endpoint.
    const isOrg = await this.checkOrgExists(owner);

    const url = isOrg
      ? `${GITEA_API_URL}/api/v1/orgs/${encodeURIComponent(owner)}/repos`
      : `${GITEA_API_URL}/api/v1/admin/users/${encodeURIComponent(owner)}/repos`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `token ${GITEA_ADMIN_TOKEN}`,
      },
      body: JSON.stringify({
        name,
        private: isPrivate,
        auto_init: true,
        template: isTemplate,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      if (response.status === 409) return; // Repository already exists.
      upstreamFailure("failed to create repo", response.status, error, {
        owner,
        repo: name,
      });
      throw new Error(`Failed to create repository`);
    }

    return response.json();
  },

  async generateRepoFromTemplate(
    templateOwner: string,
    templateRepo: string,
    owner: string,
    name: string,
  ) {
    const response = await fetch(
      `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(templateOwner)}/${encodeURIComponent(templateRepo)}/generate`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `token ${GITEA_ADMIN_TOKEN}`,
        },
        body: JSON.stringify({
          owner,
          name,
          private: true,
          git_content: true,
          git_hooks: false,
          webhooks: false,
          topics: true,
          avatar: false,
          labels: true,
        }),
      },
    );

    if (!response.ok) {
      const error = await response.text();
      if (response.status === 409) return; // Repository already exists.
      upstreamFailure(
        "failed to generate repo from template",
        response.status,
        error,
        { templateOwner, templateRepo, owner, repo: name },
      );
      throw new Error(`Failed to generate repository from template`);
    }

    return response.json();
  },

  async checkRepoExists(owner: string, name: string) {
    const response = await fetch(
      `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
      {
        method: "GET",
        headers: {
          Authorization: `token ${GITEA_ADMIN_TOKEN}`,
        },
      },
    );

    return response.ok;
  },

  async checkOrgExists(org: string) {
    const response = await fetch(
      `${GITEA_API_URL}/api/v1/orgs/${encodeURIComponent(org)}`,
      {
        headers: { Authorization: `token ${GITEA_ADMIN_TOKEN}` },
      },
    );
    return response.ok;
  },

  async ensureOrgExists(org: string) {
    if (await this.checkOrgExists(org)) return;

    const response = await fetch(`${GITEA_API_URL}/api/v1/orgs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `token ${GITEA_ADMIN_TOKEN}`,
      },
      body: JSON.stringify({
        username: org,
        visibility: "private",
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      upstreamFailure("failed to create org", response.status, error, { org });
      throw new Error(`Failed to create organization`);
    }
  },

  async addUserToOrg(org: string, username: string) {
    // Gitea does not support adding users directly to Organizations.
    // Users must be added to a Team within the Organization.
    // First, check if a default team exists; if not, create one.

    const teamsResponse = await fetch(
      `${GITEA_API_URL}/api/v1/orgs/${encodeURIComponent(org)}/teams`,
      {
        headers: {
          Authorization: `token ${GITEA_ADMIN_TOKEN}`,
        },
      },
    );

    let teamId;
    if (teamsResponse.ok) {
      const teams = await teamsResponse.json();
      // Search for a team named "members" or default to the first available team.
      const defaultTeam =
        teams.find((t: any) => t.name === "members" || t.name === "Owners") ||
        teams[0];

      if (defaultTeam) {
        teamId = defaultTeam.id;
      }
    }

    // If no suitable team exists, create a default "members" team.
    if (!teamId) {
      const createTeamResponse = await fetch(
        `${GITEA_API_URL}/api/v1/orgs/${encodeURIComponent(org)}/teams`,
        {
          method: "POST",
          headers: {
            Authorization: `token ${GITEA_ADMIN_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: "members",
            description: "Default members team",
            permission: "read", // read, write, or admin
            can_create_org_repo: false,
            includes_all_repositories: true,
          }),
        },
      );

      if (createTeamResponse.ok) {
        const team = await createTeamResponse.json();
        teamId = team.id;
      } else {
        const errorText = await createTeamResponse.text();
        upstreamFailure(
          "failed to create team",
          createTeamResponse.status,
          errorText,
          { org },
        );
        throw new Error(`Failed to create team`);
      }
    }

    // Add the user to the identified team.
    const addMemberResponse = await fetch(
      `${GITEA_API_URL}/api/v1/teams/${teamId}/members/${encodeURIComponent(username)}`,
      {
        method: "PUT",
        headers: {
          Authorization: `token ${GITEA_ADMIN_TOKEN}`,
        },
      },
    );

    if (!addMemberResponse.ok) {
      const errorText = await addMemberResponse.text();
      upstreamFailure(
        "failed to add user to team",
        addMemberResponse.status,
        errorText,
        { org, teamId },
      );
      throw new Error(`Failed to add user to organization`);
    }
  },

  async ensureUserExists(username: string, email: string) {
    // Check if the user already exists.
    const check = await fetch(
      `${GITEA_API_URL}/api/v1/users/${encodeURIComponent(username)}`,
      {
        headers: { Authorization: `token ${GITEA_ADMIN_TOKEN}` },
      },
    );

    if (check.ok) return;

    // Create the user if they do not exist. A random password is generated as it is not used for auth.
    const password =
      (await import("crypto"))
        .randomBytes(12)
        .toString("base64url")
        .slice(0, 8) + "A1!";
    const create = await fetch(`${GITEA_API_URL}/api/v1/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `token ${GITEA_ADMIN_TOKEN}`,
      },
      body: JSON.stringify({
        username,
        email,
        password,
        must_change_password: false,
      }),
    });

    if (!create.ok) {
      const err = await create.text();
      upstreamFailure("failed to create gitea user", create.status, err, {});
      throw new Error(`Failed to create user`);
    }
  },

  async getContents(
    owner: string,
    repo: string,
    filepath: string = "",
    ref?: string,
  ) {
    let url = `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeRepoPath(filepath)}`;
    if (ref) {
      url += `?ref=${encodeURIComponent(ref)}`;
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `token ${GITEA_ADMIN_TOKEN}`,
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      const error = await response.text();
      upstreamFailure("failed to get contents", response.status, error, {
        owner,
        repo,
        filepath,
      });
      throw new Error(`Failed to get contents`);
    }

    return response.json();
  },

  async getArchive(owner: string, repo: string, ref: string) {
    const url = `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/archive/${encodeURIComponent(ref)}.zip`;

    const response = await fetch(url, {
      headers: {
        Authorization: `token ${GITEA_ADMIN_TOKEN}`,
      },
    });

    if (!response.ok) {
      const error = await response.text();
      upstreamFailure("failed to get archive", response.status, error, {
        owner,
        repo,
      });
      throw new Error(`Failed to get archive`);
    }

    return response.arrayBuffer();
  },

  async createCommit(
    owner: string,
    repo: string,
    branch: string,
    message: string,
    files: Array<{
      path: string;
      content: string | Buffer;
      status: "modified" | "added" | "deleted";
    }>,
    author?: { name: string; email: string },
  ) {
    // Strategy: Create a temporary branch, push all changes there, then squash merge to main
    const tempBranchName = `temp-commit-${Date.now()}`;

    try {
      // Step 1: Get the current branch's latest commit SHA
      const branchUrl = `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches/${encodeURIComponent(branch)}`;
      const branchResponse = await fetch(branchUrl, {
        headers: {
          Authorization: `token ${GITEA_ADMIN_TOKEN}`,
        },
      });

      if (!branchResponse.ok) {
        throw new Error("Failed to get branch info");
      }

      const branchData = await branchResponse.json();
      const baseSha = branchData.commit.id;

      // Step 2: Create a temporary branch from the current branch
      const createBranchUrl = `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches`;
      const createBranchResponse = await fetch(createBranchUrl, {
        method: "POST",
        headers: {
          Authorization: `token ${GITEA_ADMIN_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          new_branch_name: tempBranchName,
          old_ref_name: branch,
        }),
      });

      if (!createBranchResponse.ok) {
        throw new Error("Failed to create temporary branch");
      }

      // Step 3: Push all file changes to the temporary branch
      const results = [];
      for (const file of files) {
        try {
          const cleanPath = file.path.replace(/^\/+/, "");
          const encodedPath = encodeRepoPath(cleanPath);
          const url = `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;

          if (file.status === "deleted") {
            // Get file SHA first
            const getResponse = await fetch(`${url}?ref=${tempBranchName}`, {
              headers: {
                Authorization: `token ${GITEA_ADMIN_TOKEN}`,
              },
            });

            if (getResponse.ok) {
              const fileData = await getResponse.json();

              // Delete the file
              const deleteResponse = await fetch(url, {
                method: "DELETE",
                headers: {
                  Authorization: `token ${GITEA_ADMIN_TOKEN}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  sha: fileData.sha,
                  message: `Delete ${cleanPath}`,
                  branch: tempBranchName,
                  ...(author && { author }),
                }),
              });

              if (!deleteResponse.ok) {
                throw new Error(`Failed to delete ${cleanPath}`);
              }
            }
          } else {
            // For both create and update
            let sha: string | undefined;

            // Try to get existing file SHA from the temp branch
            let getResponse = await fetch(`${url}?ref=${tempBranchName}`, {
              headers: {
                Authorization: `token ${GITEA_ADMIN_TOKEN}`,
              },
            });

            // Fallback: Try getting SHA from the base branch if temp branch fails (e.g. 404 but file exists in main)
            if (!getResponse.ok && getResponse.status === 404) {
              getResponse = await fetch(`${url}?ref=${branch}`, {
                headers: {
                  Authorization: `token ${GITEA_ADMIN_TOKEN}`,
                },
              });
            }

            if (getResponse.ok) {
              const fileData = await getResponse.json();
              sha = fileData.sha;
            }

            // Create or update the file
            const contentBase64 = Buffer.isBuffer(file.content)
              ? file.content.toString("base64")
              : Buffer.from(file.content).toString("base64");

            const method = sha ? "PUT" : "POST";

            const response = await fetch(url, {
              method,
              headers: {
                Authorization: `token ${GITEA_ADMIN_TOKEN}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                content: contentBase64,
                message: `${sha ? "Update" : "Add"} ${cleanPath}`,
                branch: tempBranchName,
                ...(sha && { sha }),
                ...(author && { author }),
              }),
            });

            if (!response.ok) {
              const error = await response.text();
              const action = sha ? "update" : "create";
              upstreamFailure(
                `failed to ${action} file`,
                response.status,
                error,
                {
                  owner,
                  repo,
                  filePath: file.path,
                },
              );
              throw new Error(
                `Failed to ${action} ${JSON.stringify(file.path)}: ${error}`,
              );
            }
          }

          results.push({ path: file.path, success: true });
        } catch (error) {
          logger.error(
            { err: error, owner, repo, filePath: file.path },
            "commit failed",
          );
          throw error; // Fail fast - if any file fails, abort
        }
      }

      // Step 4: Create a pull request and merge it with squash
      const prUrl = `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`;
      const prResponse = await fetch(prUrl, {
        method: "POST",
        headers: {
          Authorization: `token ${GITEA_ADMIN_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: message,
          head: tempBranchName,
          base: branch,
          body: `Automated commit: ${message}`,
        }),
      });

      if (!prResponse.ok) {
        throw new Error("Failed to create pull request");
      }

      const prData = await prResponse.json();
      const prNumber = prData.number;

      // Step 5: Merge the PR with squash
      const mergeUrl = `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/merge`;

      let mergeResponse;
      let attempts = 0;
      const maxAttempts = 3;

      while (attempts < maxAttempts) {
        mergeResponse = await fetch(mergeUrl, {
          method: "POST",
          headers: {
            Authorization: `token ${GITEA_ADMIN_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            Do: "squash",
            merge_message_field: message,
            delete_branch_after_merge: true,
          }),
        });

        if (mergeResponse.ok) break;

        const error = await mergeResponse.clone().text();
        if (error.includes("Please try again later")) {
          attempts++;
          if (attempts < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, 1000));
            continue;
          }
        }

        break;
      }

      if (!mergeResponse?.ok) {
        const error = await mergeResponse?.text();

        if (error && error.includes("nothing to commit")) {
          await this.deleteBranch(owner, repo, tempBranchName);
          return {
            success: true,
            results,
          };
        }

        // Try to clean up the branch
        await this.deleteBranch(owner, repo, tempBranchName);
        throw new Error(`Failed to merge: ${error}`);
      }

      return {
        success: true,
        results,
      };
    } catch (error) {
      // Clean up temporary branch on error
      try {
        await this.deleteBranch(owner, repo, tempBranchName);
      } catch (cleanupError) {
        logger.error(
          { err: cleanupError, owner, repo },
          "failed to clean up temp branch",
        );
      }
      throw error;
    }
  },

  async deleteBranch(owner: string, repo: string, branch: string) {
    const url = `${GITEA_API_URL}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches/${encodeURIComponent(branch)}`;
    await fetch(url, {
      method: "DELETE",
      headers: {
        Authorization: `token ${GITEA_ADMIN_TOKEN}`,
      },
    });
  },
};
