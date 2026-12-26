import { NextRequest, NextResponse } from "next/server";
import { env } from "process";
import {
  createOutboundFetch,
  ServiceUnavailableError,
} from "@tutly/api/lib/outbound";
import { db } from "@tutly/db";
import { createLogger } from "@tutly/logger";
import { assignmentRepoAccess, submissionRepoAccess } from "@/lib/git-access";
import { auth } from "@/server/auth";
import { temporaryPasswordBlock } from "@/lib/auth/temporary-password-gate";
import { withRequestContext } from "@/lib/request-context";

const logger = createLogger("web:api:git");

export const dynamic = "force-dynamic";

const fetch = createOutboundFetch({
  service: "The code repository service",
  timeoutMs: 60_000,
  untilHeaders: true,
});

const GITEA_API_URL = env.GITEA_API_URL;
const GITEA_ADMIN_TOKEN = env.GITEA_ADMIN_TOKEN;

const GIT_ENDPOINTS = ["info/refs", "git-upload-pack", "git-receive-pack"];
const GIT_SERVICES = ["git-upload-pack", "git-receive-pack"];
const REPO_PATH_RE = /^[\w-]+(?:\.[\w-]+)*\/[\w-]+(?:\.[\w-]+)*$/;
const ARCHIVE_PATH_RE = /^archive\/[\w-]+(?:\.[\w-]+)*\.(?:zip|tar\.gz)$/;

async function handleGitRequest(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  if (!GITEA_API_URL || !GITEA_ADMIN_TOKEN) {
    return new NextResponse("Gitea configuration missing", { status: 500 });
  }

  // Authenticate the user session using headers forwarded from the request.
  const headers = new Headers(req.headers);
  const requestUrl = new URL(req.url);
  let token = requestUrl.searchParams.get("token");

  // Handle Git appending path to query param
  // e.g. token=XYZ/info/refs
  let extraPathParts: string[] = [];

  if (token && token.includes("/")) {
    const parts = token.split("/");
    token = parts[0];
    extraPathParts = parts.slice(1);
  }

  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  } else {
    const authHeader = headers.get("authorization");
    if (authHeader && authHeader.startsWith("Basic ")) {
      try {
        const base64Credentials = authHeader.split(" ")[1];
        const credentials = Buffer.from(base64Credentials, "base64").toString(
          "ascii",
        );
        const [username, password] = credentials.split(":");

        // If a password is provided, it is treated as the session token (Bearer token).
        if (password) {
          headers.set("authorization", `Bearer ${password}`);
        }
      } catch (e) {
        logger.warn({ err: e }, "failed to parse basic auth header");
      }
    }
  }

  const session = await auth.api.getSession({ headers });

  if (!session?.user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Basic realm="Git Access"',
        },
      },
    );
  }

  const passwordBlock = temporaryPasswordBlock(session);
  if (passwordBlock) return passwordBlock;

  const { path } = await params;
  const pathParts = path;
  const action = pathParts[0];

  // Validate the Git Proxy path structure.
  // Expected formats:
  // - /api/git/assignment/[assignmentId]/...
  // - /api/git/submission/[submissionId]/...

  if (action !== "assignment" && action !== "submission") {
    return new NextResponse("Not Found", { status: 404 });
  }

  // pathParts: ["assignment", "123", "info", "refs"] OR ["submission", "456", "git-upload-pack"]
  const type = pathParts[0]; // "assignment" | "submission"
  let cleanId = pathParts[1] ?? "";
  let gitPathParts = pathParts.slice(2);

  // Append extra path parts extracted from token
  if (extraPathParts.length > 0) {
    gitPathParts = [...gitPathParts, ...extraPathParts];
  }

  if (cleanId.endsWith(".git")) {
    cleanId = cleanId.replace(/\.git$/, "");
  }

  const access =
    type === "assignment"
      ? await assignmentRepoAccess(db, session.user, cleanId)
      : await submissionRepoAccess(db, session.user, cleanId);

  if (!access) {
    return new NextResponse("Repo not found", { status: 404 });
  }
  if (!(req.method === "POST" ? access.canWrite : access.canRead)) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  const targetRepoPath = access.repoPath;

  if (!REPO_PATH_RE.test(targetRepoPath)) {
    return new NextResponse("Bad request", { status: 400 });
  }

  const gitPath = gitPathParts.join("/");
  const endpoint = GIT_ENDPOINTS.find((e) => e === gitPath);
  let upstreamPath: string;
  if (endpoint) {
    upstreamPath = `${targetRepoPath}.git/${endpoint}`;
  } else if (ARCHIVE_PATH_RE.test(gitPath)) {
    upstreamPath = `${targetRepoPath}/${gitPath}`;
  } else {
    return new NextResponse("Not Found", { status: 404 });
  }
  const service = GIT_SERVICES.find(
    (s) => s === requestUrl.searchParams.get("service"),
  );

  let upstreamUrl: URL;
  try {
    const apiBase = new URL(GITEA_API_URL);
    const basePath = apiBase.pathname.replace(/^\/+|\/+$/g, "");
    const relativePath = basePath
      ? `${basePath}/${upstreamPath}`
      : upstreamPath;
    upstreamUrl = new URL(`${apiBase.origin}/${relativePath}`);
    if (upstreamUrl.origin !== apiBase.origin) {
      return new NextResponse("Forbidden: invalid upstream", { status: 403 });
    }
    if (service) upstreamUrl.searchParams.set("service", service);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }

  // Proxy to Gitea
  headers.set("Authorization", `token ${GITEA_ADMIN_TOKEN}`); // Overwrite with Gitea admin token for proxy
  headers.delete("cookie");
  headers.delete("x-api-key");
  headers.delete("host");
  headers.delete("connection");

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      method: req.method,
      headers: headers,
      body: req.body,
      // @ts-expect-error duplex is required when streaming a request body but is
      // absent from the DOM RequestInit type.
      duplex: "half",
    });

    // Security: Only pass through essential headers (Allowlist approach)
    const safeHeaders = new Headers();
    const allowedHeaders = [
      "content-type",
      "cache-control",
      "pragma",
      "expires",
      "date",
      "last-modified",
    ];

    upstreamResponse.headers.forEach((value, key) => {
      if (allowedHeaders.includes(key.toLowerCase())) {
        safeHeaders.set(key, value);
      }
    });

    return new NextResponse(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: safeHeaders,
    });
  } catch (error) {
    logger.error(
      { err: error, repoPath: targetRepoPath },
      "git proxy request failed",
    );
    if (error instanceof ServiceUnavailableError) {
      return new NextResponse(error.message, { status: 503 });
    }
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

const handler = withRequestContext(handleGitRequest);

export { handler as GET, handler as POST };
