# api

## 0.0.3

### Patch Changes

- [#238](https://github.com/TutlyLabs/Tutly/pull/238) [`75053b9`](https://github.com/TutlyLabs/Tutly/commit/75053b93b57dbf7a4b5a9c24b2f95f07fe77e571) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Add liveness and readiness checks, JSON request logs with a request id, and a clean shutdown to the API. Web images built without a version still make browsers on the previous release reload.

## 0.0.2

### Patch Changes

- [#171](https://github.com/TutlyLabs/Tutly/pull/171) [`c78e367`](https://github.com/TutlyLabs/Tutly/commit/c78e367be094f75581db666e743b4185743a755c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Patch security advisories and update dependencies to their latest releases within the current major.

  Upgrades better-auth to 1.6.35 (API keys now come from `@better-auth/api-key`), Next.js to 16.5, simple-git to 4, adm-zip to 0.6, sharp to 0.35 and xlsx to 0.20.3. The git proxy only forwards known smart-HTTP endpoints, and the video worker no longer logs environment-derived values.
