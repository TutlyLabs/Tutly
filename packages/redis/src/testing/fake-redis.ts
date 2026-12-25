import { createServer } from "node:net";
import type { AddressInfo, Socket } from "node:net";

type Entry = { value: string; expiresAt: number };

const bulk = (value: string | null) =>
  value === null ? "$-1\r\n" : `$${Buffer.byteLength(value)}\r\n${value}\r\n`;

function parseCommands(buffer: string) {
  const commands: string[][] = [];
  let rest = buffer;
  for (;;) {
    const header = /^\*(\d+)\r\n/.exec(rest);
    if (!header) break;
    let cursor = header[0].length;
    const args: string[] = [];
    for (let i = 0; i < Number(header[1]); i++) {
      const size = /^\$(\d+)\r\n/.exec(rest.slice(cursor));
      if (!size) return { commands, rest };
      const start = cursor + size[0].length;
      const end = start + Number(size[1]);
      if (rest.length < end + 2) return { commands, rest };
      args.push(rest.slice(start, end));
      cursor = end + 2;
    }
    commands.push(args);
    rest = rest.slice(cursor);
  }
  return { commands, rest };
}

export interface FakeRedis {
  url: string;
  commands: string[][];
  data: Map<string, Entry>;
  /** While true the server accepts connections but never answers. */
  hang: boolean;
  stop(): Promise<void>;
}

/** Just enough of the wire protocol to run the real client without a server. */
export async function startFakeRedis(port = 0): Promise<FakeRedis> {
  const sockets = new Set<Socket>();
  const data = new Map<string, Entry>();
  const commands: string[][] = [];

  const read = (key: string) => {
    const entry = data.get(key);
    if (!entry || entry.expiresAt <= Date.now()) return null;
    return entry.value;
  };

  const reply = (args: string[]): string => {
    const [name = "", key = "", value = "", mode, ttl] = args;
    switch (name.toLowerCase()) {
      case "info":
        return bulk("loading:0\r\n");
      case "ping":
        return "+PONG\r\n";
      case "get":
        return bulk(read(key));
      case "mget":
        return `*${args.length - 1}\r\n${args
          .slice(1)
          .map((k) => bulk(read(k)))
          .join("")}`;
      case "set": {
        const unit = mode?.toLowerCase() === "px" ? 1 : 1_000;
        data.set(key, {
          value,
          expiresAt: ttl ? Date.now() + Number(ttl) * unit : Infinity,
        });
        return "+OK\r\n";
      }
      case "client":
      case "select":
        return "+OK\r\n";
      default:
        return `-ERR unknown command '${name}'\r\n`;
    }
  };

  const fake = { commands, data, hang: false };

  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => undefined);
    let pending = "";
    socket.on("data", (chunk) => {
      if (fake.hang) return;
      const parsed = parseCommands(pending + chunk.toString("latin1"));
      pending = parsed.rest;
      for (const raw of parsed.commands) {
        const args = raw.map((a) => Buffer.from(a, "latin1").toString("utf8"));
        commands.push(args);
        socket.write(reply(args));
      }
    });
  });

  await new Promise<void>((resolve) =>
    server.listen(port, "127.0.0.1", resolve),
  );
  const { port: boundPort } = server.address() as AddressInfo;

  return Object.assign(fake, {
    url: `redis://127.0.0.1:${boundPort}`,
    stop: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  });
}
