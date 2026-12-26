import { NextRequest } from "next/server";
import * as callback from "@/app/api/test-runner/callback/route";
import * as claim from "@/app/api/test-runner/claim/route";

import type { CodeResult, CodeRun, RunOutcome } from "@tutly/utils/code-run";

import { SERVICE_SECRET } from "./services";

const ROUTES = { claim, callback };

/** What the runner sends. */
export async function post(route: keyof typeof ROUTES, body: object) {
  const response = await ROUTES[route].POST(
    new NextRequest("http://localhost:3000/api/test-runner", {
      method: "POST",
      headers: { "x-service-token": SERVICE_SECRET },
      body: JSON.stringify(body),
    }),
  );
  return {
    status: response.status,
    body: (await response.json()) as {
      claimed?: boolean;
      run?: { codeRun: CodeRun };
    },
  };
}

/** Plays the runner for one hand-in. */
export async function check(testRunId: string, outcomes: RunOutcome[]) {
  const { body } = await post("claim", { testRunId });
  const { codeRun } = body.run!;
  const codeResult: CodeResult = {
    status: "DONE",
    results: codeRun.tests.map(({ id }, index) => ({
      id,
      outcome: outcomes[index]!,
      timeMs: 12,
      stdout: `output ${index + 1}`,
    })),
  };
  await post("callback", { testRunId, codeResult });
  return codeRun;
}
