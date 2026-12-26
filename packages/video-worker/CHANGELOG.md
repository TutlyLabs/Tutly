# video-worker

## 0.2.0

### Minor Changes

- [#433](https://github.com/TutlyLabs/Tutly/pull/433) [`811dd32`](https://github.com/TutlyLabs/Tutly/commit/811dd327f3fb8d25152443de1af24da352ad2002) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - An uploaded class is ready in seconds when it comes from a meeting or a recorder: it is only repackaged. Everything else is encoded once, to 720p, on one processor core. A failed upload is kept for a week, so that "Try again" works.

## 0.1.3

### Patch Changes

- [#237](https://github.com/TutlyLabs/Tutly/pull/237) [`7072988`](https://github.com/TutlyLabs/Tutly/commit/707298839198b756f6fbb364943fcc62cdc5fabc) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add optional tracing and job metrics to the workers. A trace now continues from the web request through the queue to the job.

## 0.1.2

### Patch Changes

- [#198](https://github.com/TutlyLabs/Tutly/pull/198) [`b32a766`](https://github.com/TutlyLabs/Tutly/commit/b32a766f8b61c4b631098abfaedc64ddb56db060) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add separate liveness and readiness checks to the web app and both workers, and finish open requests and running jobs before stopping. The video worker image starts again. A browser still on the previous version reloads after a release instead of failing to load files.

- [#206](https://github.com/TutlyLabs/Tutly/pull/206) [`9e7b99c`](https://github.com/TutlyLabs/Tutly/commit/9e7b99cf83d18d8f9eb9dfd96744b5b3445cc1b0) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Stop requests from hanging when an outside service is slow or down.

- [#193](https://github.com/TutlyLabs/Tutly/pull/193) [`a0a1b18`](https://github.com/TutlyLabs/Tutly/commit/a0a1b180ed9acee6493130d9df3155db5a40f302) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Every server log line is now JSON with a request id that follows a request from the web app to the workers, plus user and organization ids. Emails, tokens, passwords, request bodies and query arguments are redacted.

## 0.1.1

### Patch Changes

- [#171](https://github.com/TutlyLabs/Tutly/pull/171) [`c78e367`](https://github.com/TutlyLabs/Tutly/commit/c78e367be094f75581db666e743b4185743a755c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Patch security advisories and update dependencies to their latest releases within the current major.

  Upgrades better-auth to 1.6.35 (API keys now come from `@better-auth/api-key`), Next.js to 16.5, simple-git to 4, adm-zip to 0.6, sharp to 0.35 and xlsx to 0.20.3. The git proxy only forwards known smart-HTTP endpoints, and the video worker no longer logs environment-derived values.

## 0.1.0

### Minor Changes

- [#105](https://github.com/TutlyLabs/Tutly/pull/105) [`383a90d`](https://github.com/TutlyLabs/Tutly/commit/383a90df626c3da5f9e9a35c85b3859cba59def8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Self-hosted HLS class video pipeline.

  - New `video-worker` package: BullMQ + ffmpeg transcoder that consumes raw uploads from S3 and produces adaptive HLS (480p / 720p / 1080p) with a source-aware ladder.
  - Web: HLS upload UI with drag/drop and multipart resumable upload (≥50 MB); Vidstack-based player with server-side resume position and `captionsUrl` support; offline downloads on Capacitor with quality picker, pause / resume / ETA, and a per-viewer watermark on the offline page.
  - New `/tutor/video-runs` admin view for monitoring transcode jobs; in-app notifications when a transcode finishes or fails; stuck-job watchdog.
  - Access scoping on `videos.getStatus` by enrollment; HEAD-based size verification on upload; timing-safe worker secret compare.
  - "Add class" CTA on the course detail page so freshly created courses aren't a dead-end for instructors.
  - `dev:video-worker` script in the root `package.json` mirroring `dev:web` / `dev:landing`.
