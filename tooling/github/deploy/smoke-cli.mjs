import { createProbe, createSmoke } from "./world.mjs";

const baseUrl = process.argv[2] || process.env.VERIFY_URL;
const probeToken = process.env.PROBE_TOKEN;
if (!baseUrl) throw new Error("usage: smoke-cli.mjs <base url>, or set VERIFY_URL");

if (process.env.CHECK_READY === "true") {
  const { ok, httpStatus, version } = await createProbe({ baseUrl, probeToken })();
  if (!ok) {
    console.error(
      httpStatus === 403
        ? "::error::Blocked before reaching the app (403). Check the edge rule and DEPLOY_PROBE_TOKEN."
        : `::error::The app is not ready (${httpStatus ?? "no response"}).`,
    );
    process.exit(1);
  }
  console.log(`  ready, version ${version}`);
}
await createSmoke({ baseUrl, probeToken, log: console.log })();
