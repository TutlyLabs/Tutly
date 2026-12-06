# @tutly/mcp-tools

## 0.0.2

### Patch Changes

- [#166](https://github.com/TutlyLabs/Tutly/pull/166) [`c6695fc`](https://github.com/TutlyLabs/Tutly/commit/c6695fc5a4ab4b720ef5b000a8348ad7c8eab2e1) Thanks [@askarthikey](https://github.com/askarthikey)! - Add MCP tools to list, create, update and delete courses. They follow the web app's rules: only instructors create courses, course managers update them, and only the creating instructor can delete one. Deleting a course detaches its classes, assignments and enrolments rather than deleting them.

## 0.0.1

### Patch Changes

- [#171](https://github.com/TutlyLabs/Tutly/pull/171) [`c78e367`](https://github.com/TutlyLabs/Tutly/commit/c78e367be094f75581db666e743b4185743a755c) Thanks [@UdaySagar-Git](https://github.com/UdaySagar-Git)! - Patch security advisories and update dependencies to their latest releases within the current major.

  Upgrades better-auth to 1.6.35 (API keys now come from `@better-auth/api-key`), Next.js to 16.5, simple-git to 4, adm-zip to 0.6, sharp to 0.35 and xlsx to 0.20.3. The git proxy only forwards known smart-HTTP endpoints, and the video worker no longer logs environment-derived values.
