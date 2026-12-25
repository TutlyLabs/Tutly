import http from "node:http";
import type { IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

/** What has been uploaded, by object key. */
export const storedObjects = ((
  globalThis as { integrationObjects?: Map<string, Buffer> }
).integrationObjects ??= new Map());

const BUCKET = "integration-tests";

const read = async (stream: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

const keyOf = (url = "/") =>
  decodeURIComponent(new URL(url, "http://localhost").pathname).replace(
    `/${BUCKET}/`,
    "",
  );

/** Serves enough of the object storage API for the real client to use it. */
export async function startObjectStore() {
  const server = http.createServer((request, response) => {
    void (async () => {
      const key = keyOf(request.url);
      const stored = storedObjects.get(key);
      if (request.method === "PUT") {
        storedObjects.set(key, await read(request));
        response.writeHead(200, { etag: '"stored"' }).end();
      } else if (request.method === "DELETE") {
        storedObjects.delete(key);
        response.writeHead(204).end();
      } else if (!stored) {
        response.writeHead(404).end();
      } else {
        response.writeHead(200, { "content-length": stored.length });
        response.end(request.method === "HEAD" ? undefined : stored);
      }
    })();
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  server.unref();
  const { port } = server.address() as AddressInfo;
  return { endpoint: `http://127.0.0.1:${port}`, bucket: BUCKET };
}

/** Uploads to a signed URL, as the browser does. */
export const uploadTo = (url: string, body: string) =>
  new Promise<number | undefined>((resolve, reject) => {
    http
      .request(url, { method: "PUT" }, (response) => {
        response.resume();
        resolve(response.statusCode);
      })
      .on("error", reject)
      .end(body);
  });
