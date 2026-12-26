# runner-orchestrator

## 0.6.0

### Minor Changes

- [#460](https://github.com/TutlyLabs/Tutly/pull/460) [`1114397`](https://github.com/TutlyLabs/Tutly/commit/11143976ab108dc17d58c3b2c1b5cd62b23f0a1a) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The runner can compile and run C, C++, Java, Python, JavaScript and SQL. Each language is an image of its own that is added to the server by hand; without them nothing changes. New settings, both optional: `CODE_CPU_LIMIT` and `CODE_IMAGE_PREFIX`.

- [#393](https://github.com/TutlyLabs/Tutly/pull/393) [`fc3c6fe`](https://github.com/TutlyLabs/Tutly/commit/fc3c6fe6dc8ce6489a229369005a998d55b5ac94) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Hidden tests run on their own now, after the visible ones and without a network. Only assignments with hidden tests take longer for it. The runner no longer needs a folder on the server: `WORK_DIR` and `WORK_DIR_HOST` can go. Update the orchestrator and the browser image together.

## 0.5.1

### Patch Changes

- [#417](https://github.com/TutlyLabs/Tutly/pull/417) [`224dde7`](https://github.com/TutlyLabs/Tutly/commit/224dde751ae2138bd6ad60172eb00ccbf4b87758) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - A run is over when its tests are done. It used to wait for every download of the page, and some never end, so a run could take a minute longer or end as an error.

## 0.5.0

### Minor Changes

- [#377](https://github.com/TutlyLabs/Tutly/pull/377) [`856beac`](https://github.com/TutlyLabs/Tutly/commit/856beac33407cccb9bd1731a3f23430395f6ed7d) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - A new version of the runner can be compared with the one before: `src/compare.ts` runs the newest hand-ins again and shows where the results differ, how long they take and how much memory they need. It changes nothing.

- [#355](https://github.com/TutlyLabs/Tutly/pull/355) [`42b5510`](https://github.com/TutlyLabs/Tutly/commit/42b5510ba34c1d971e9db3d69200f71fd601e99d) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - The runner only has its browser mode now. Jest mode, which was off by default, is gone together with its image and settings. With any other `RUNNER_MODE` the runner stops at the start and says why.

- [#366](https://github.com/TutlyLabs/Tutly/pull/366) [`3011024`](https://github.com/TutlyLabs/Tutly/commit/3011024e69c6052169c3b4999003c915515beea8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Test results are collected on a page of its own, which the code of a submission cannot reach. They count only when they come from the test tools, and only test files get those tools. A project that is not complete is now reported at once instead of after 45 seconds.

## 0.4.3

### Patch Changes

- [#316](https://github.com/TutlyLabs/Tutly/pull/316) [`1d5e333`](https://github.com/TutlyLabs/Tutly/commit/1d5e333f55f760c8597cb2cec033534cdef32f6b) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Tests an instructor hides with the "Hidden" switch stay hidden: their names, messages and number no longer reach students, and hiding a second file is saved.

## 0.4.2

### Patch Changes

- [#237](https://github.com/TutlyLabs/Tutly/pull/237) [`7072988`](https://github.com/TutlyLabs/Tutly/commit/707298839198b756f6fbb364943fcc62cdc5fabc) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add optional tracing and job metrics to the workers. A trace now continues from the web request through the queue to the job.

## 0.4.1

### Patch Changes

- [#198](https://github.com/TutlyLabs/Tutly/pull/198) [`b32a766`](https://github.com/TutlyLabs/Tutly/commit/b32a766f8b61c4b631098abfaedc64ddb56db060) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add separate liveness and readiness checks to the web app and both workers, and finish open requests and running jobs before stopping. The video worker image starts again. A browser still on the previous version reloads after a release instead of failing to load files.

- [#193](https://github.com/TutlyLabs/Tutly/pull/193) [`a0a1b18`](https://github.com/TutlyLabs/Tutly/commit/a0a1b180ed9acee6493130d9df3155db5a40f302) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Every server log line is now JSON with a request id that follows a request from the web app to the workers, plus user and organization ids. Emails, tokens, passwords, request bodies and query arguments are redacted.

## 0.4.0

### Minor Changes

- [#154](https://github.com/TutlyLabs/Tutly/pull/154) [`53bf7b8`](https://github.com/TutlyLabs/Tutly/commit/53bf7b827a4e327f9823b51476b09a8492384812) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add an opt-in `RUNNER_MODE=jest` autoeval runtime (node + happy-dom in the `tutly-jest-runner` image) alongside the default browser runner.

  `RUNNER_MODE` defaults to `browser`, so existing deployments keep running the Sandpack-in-Chromium runner with the same image, limits and recovery behavior. Setting `RUNNER_MODE=jest` switches to the lighter Jest image (512 MB default), which shares the deadline, CPU, image-check and retry handling. `/health` now reports the active mode, and the jest image is published from the same release tag in a separate job.

## 0.3.1

### Patch Changes

- [#168](https://github.com/TutlyLabs/Tutly/pull/168) [`e8863b0`](https://github.com/TutlyLabs/Tutly/commit/e8863b0ca58cfc824d6fb8cfb2258730c1d6d41f) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Harden the test runner: hard per-job deadline with self-restart, work dir moved out of /tmp with a health watchdog, browser image re-pulled if removed, lower CPU priority for test containers, and timed-out `docker run` processes are killed.

- [#172](https://github.com/TutlyLabs/Tutly/pull/172) [`ffd6110`](https://github.com/TutlyLabs/Tutly/commit/ffd6110f8aed404df9d2d357773379c4193ee485) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Make test runs self-healing: the runner now picks up any queued run from the database, retries web calls, and retries interrupted runs once instead of failing them.

- [#171](https://github.com/TutlyLabs/Tutly/pull/171) [`c78e367`](https://github.com/TutlyLabs/Tutly/commit/c78e367be094f75581db666e743b4185743a755c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Patch security advisories and update dependencies to their latest releases within the current major.

  Upgrades better-auth to 1.6.35 (API keys now come from `@better-auth/api-key`), Next.js to 16.5, simple-git to 4, adm-zip to 0.6, sharp to 0.35 and xlsx to 0.20.3. The git proxy only forwards known smart-HTTP endpoints, and the video worker no longer logs environment-derived values.

## 0.3.0

### Minor Changes

- [#121](https://github.com/TutlyLabs/Tutly/pull/121) [`68030af`](https://github.com/TutlyLabs/Tutly/commit/68030afa9d6820a19acb14f204236cadccff8db7) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Replace the Jest + jsdom autoeval runner with a Playwright-driven container that boots the same Sandpack bundler the editor uses. Tests now execute byte-identically to what the student sees in the preview, eliminating the "passes in editor, fails in autoeval" class of bugs (structuredClone, fetch, spec-strict spread, jsdom shims, etc.). New image: `ghcr.io/tutlylabs/tutly-browser-runner`. Per-job memory bumped to 640 MB to fit Chromium + bundler + headroom.

## 0.2.1

### Patch Changes

- [#115](https://github.com/TutlyLabs/Tutly/pull/115) [`71095b2`](https://github.com/TutlyLabs/Tutly/commit/71095b2bb6cfc63ee5547543af99a577ecb635eb) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Test runtime: swap jsdom→happy-dom and ts-jest→babel-jest (loose mode) so autoeval matches Sandpack's in-browser preview. Fixes `structuredClone is not defined`, `fetch not available`, and spec-strict spread errors for code that passes in the editor.

## 0.2.0

### Minor Changes

- [#113](https://github.com/TutlyLabs/Tutly/pull/113) [`e6e3690`](https://github.com/TutlyLabs/Tutly/commit/e6e36909eee80bf7db445b330884d78e264d77d2) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Server-side Jest test runner for SANDBOX assignments.

  - new `runner-orchestrator` worker runs each student submission in a locked-down `tutly-jest-runner` container (--network=none, memory/cpu/pids caps, no-new-privileges, cap-drop=ALL)
  - visible tests run in-browser as before for fast feedback; submit now also enqueues a `SubmissionTestRun` that the orchestrator picks up via `/api/test-runner/claim` and reports back via `/api/test-runner/callback` with an HMAC service token
  - instructors author hidden tests in a new "Hidden Tests" dialog in the sandbox editor; files live in `Attachment.hiddenTestFiles` and never reach the student
  - admin dashboard gets live status badge, per-row "Rerun tests" and "View report" buttons, and a top-bar "Rerun all submissions" action (instructor-only, 5-minute soft rate limit)
  - mentor dashboard shows per-student tests passed/failed counts
  - student view shows aggregate-only counts until the assignment deadline; visible-test failures unlock after the deadline; hidden tests never leak to students
  - schema additions: `Attachment.hiddenTestFiles`, `SubmissionTestRun.jestReport / errorMessage / attempt / triggeredByUserId`, index `(assignmentId, createdAt)`
  - new GH Action `deploy-runner-orchestrator-production.yml` builds both images and pings Coolify
