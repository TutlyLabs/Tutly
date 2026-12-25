import { onTestFinished } from "vitest";

import { acceptEmail, EMAIL_API } from "./email";

type Answer = (request: Request) => Response | Promise<Response>;

export const TEST_RUNNER = "http://test-runner.test";
export const VIDEO_WORKER = "http://video-worker.test";
export const GIT_HOST = "http://git-host.test";
export const AI_SERVICE = "https://generativelanguage.googleapis.com";

export const SERVICE_SECRET = "integration-tests-service-secret";

const accept: Answer = () => Response.json({ ok: true });

const answers = new Map<string, Answer>();
const defaults = new Map<string, Answer>([
  [EMAIL_API, acceptEmail],
  [TEST_RUNNER, accept],
  [VIDEO_WORKER, accept],
]);

/** Answers an outside service's calls for the current test and records them. */
export function fakeService(origin: string, answer: Answer = accept) {
  const calls: Request[] = [];
  answers.set(origin, (request) => {
    calls.push(request.clone());
    return answer(request);
  });
  onTestFinished(() => void answers.delete(origin));
  return calls;
}

/** Replaces `fetch`: nothing reaches the network, and unknown calls fail. */
export const localFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  const { origin } = new URL(request.url);
  const answer = answers.get(origin) ?? defaults.get(origin);
  if (!answer) {
    throw new Error(`Integration tests must not use the network: ${origin}`);
  }
  return answer(request);
};
