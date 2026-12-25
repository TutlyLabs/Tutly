import path from "node:path";
import { defineConfig } from "vitest/config";

const local = (file: string) => path.resolve(import.meta.dirname, file);

export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${local("../../apps/web/src")}/` },
      {
        find: /^server-only$/,
        replacement: local("src/harness/stubs/server-only.ts"),
      },
      {
        find: /^@video-worker\//,
        replacement: `${local("../video-worker/src")}/`,
      },
      // Encoding a real video would take longer than every other test together.
      {
        find: /^\.\/ffmpeg\.js$/,
        replacement: local("src/harness/stubs/ffmpeg.ts"),
      },
      { find: /^resend$/, replacement: local("src/harness/stubs/resend.ts") },
      {
        find: /^flydrive\/drivers\/s3$/,
        replacement: local("src/harness/stubs/s3-driver.ts"),
      },
    ],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    exclude: ["src/browser/**"],
    globalSetup: ["src/harness/global-setup.ts"],
    setupFiles: ["src/harness/setup.ts"],
    pool: "forks",
    // The API module graph is large; files share it and isolate by organisation.
    isolate: false,
    maxWorkers: process.env.CI ? 4 : 2,
    silent: "passed-only",
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
