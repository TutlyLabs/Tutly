import { createSmoke } from "./world.mjs";

const [baseUrl] = process.argv.slice(2);
if (!baseUrl) throw new Error("usage: smoke-cli.mjs <base url>");
await createSmoke({ baseUrl, log: console.log })();
