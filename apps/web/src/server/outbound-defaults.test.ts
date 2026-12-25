import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { afterEach, expect, it } from "vitest";

import { setOutboundDefaults } from "./outbound-defaults";

const original = getGlobalDispatcher();
const server = createServer((req, res) => {
  if (req.url === "/ok") res.end("fine");
});

afterEach(() => {
  setGlobalDispatcher(original);
  server.closeAllConnections();
  server.close();
});

it("gives plain fetch calls a deadline", async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  setOutboundDefaults({ headersMs: 200 });

  const answer = await fetch(`http://127.0.0.1:${port}/ok`);
  expect(await answer.text()).toBe("fine");
  await expect(fetch(`http://127.0.0.1:${port}/silent`)).rejects.toThrow();
});
