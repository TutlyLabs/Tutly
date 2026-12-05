# tutly

## 1.2.1

### Patch Changes

- [#171](https://github.com/TutlyLabs/Tutly/pull/171) [`c78e367`](https://github.com/TutlyLabs/Tutly/commit/c78e367be094f75581db666e743b4185743a755c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Patch security advisories and update dependencies to their latest releases within the current major.

  Upgrades better-auth to 1.6.35 (API keys now come from `@better-auth/api-key`), Next.js to 16.5, simple-git to 4, adm-zip to 0.6, sharp to 0.35 and xlsx to 0.20.3. The git proxy only forwards known smart-HTTP endpoints, and the video worker no longer logs environment-derived values.

## 1.2.0

### Minor Changes

- [#101](https://github.com/TutlyLabs/Tutly/pull/101) [`dafc3c7`](https://github.com/TutlyLabs/Tutly/commit/dafc3c785da41c1d956a0bdafec445b721795fe8) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - - **Workspace Mode**: Implemented complete workspace assignment submission mode allowing students to code directly in a browser-embedded VS Code connected to a local agent.
  - **S3 Architecture**: Refactored S3 client for MinIO and Cloudflare R2 compatibility, automatically omitting unsupported encryption headers locally.
  - **Data Models**: Added 8 new database schema models to track workspace configurations, test runs, and instructor reviews.
  - **Security & Stability**: Fixed codeQL alerts by parsing endpoint URLs strictly and rate-limiting the local development server.
