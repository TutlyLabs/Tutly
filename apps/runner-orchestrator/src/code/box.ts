import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

import { env } from "../env.js";

export interface ProgramLimits {
  cpuMs: number;
  memoryKb: number;
  outputBytes: number;
}

export interface ProgramResult {
  exitCode: number;
  signal: number;
  cpuMs: number;
  wallMs: number;
  memoryKb: number;
  /** Which limit has ended it. */
  reason: "time" | "memory" | "output" | null;
  stdout: string;
  stderr: string;
}

/** A busy server must not fail a right solution, so this is only the net. */
const WALL_FACTOR = 3;
const WALL_SPARE_MS = 2_000;

export const BOX_PREFIX = "tutly-code-";
/** The most a program may ask for, and some room for the rest. */
const BOX_MEMORY_MB = 768;

const dockerArgs = (image: string, name: string) => [
  "run",
  "--rm",
  "--interactive",
  "--pull=never",
  `--name=${name}`,
  "--network=none",
  "--ipc=none",
  "--log-driver=none",
  "--read-only",
  "--tmpfs=/work:rw,exec,nosuid,nodev,size=160m,uid=61001,gid=61001,mode=755",
  "--tmpfs=/box:rw,noexec,nosuid,nodev,size=32m,uid=61000,gid=61000,mode=700",
  `--memory=${BOX_MEMORY_MB}m`,
  `--memory-swap=${BOX_MEMORY_MB}m`,
  `--cpus=${env.CODE_CPU_LIMIT}`,
  `--cpu-shares=${env.JOB_CPU_SHARES}`,
  "--pids-limit=128",
  "--cap-drop=ALL",
  // Only the first process has them: it runs programs as another user.
  "--cap-add=SETUID",
  "--cap-add=SETGID",
  "--security-opt=no-new-privileges",
  image,
];

/**
 * A container for one hand-in: its files, its build and all of its tests. It
 * has no network, and it is thrown away afterwards.
 */
export class Box {
  readonly name = `${BOX_PREFIX}${randomUUID()}`;
  private readonly child: ChildProcessWithoutNullStreams;
  private received = Buffer.alloc(0);
  private wake: (() => void) | undefined;
  private failure: Error | undefined;

  constructor(image: string) {
    this.child = spawn("docker", dockerArgs(image, this.name));
    this.child.stdout.on("data", (chunk: Buffer) => {
      this.received = Buffer.concat([this.received, chunk]);
      this.wake?.();
    });
    let stderr = "";
    this.child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-1000);
    });
    this.child.stdin.on("error", () => undefined);
    const fail = (message: string) => {
      this.failure ??= new Error(message);
      this.wake?.();
    };
    this.child.on("error", (err) => fail(err.message));
    this.child.on("exit", (code) =>
      fail(`the container has ended (${code}) ${stderr}`.trim()),
    );
  }

  /** Resolves once it takes orders. */
  async ready(): Promise<this> {
    await this.line();
    return this;
  }

  get isAlive() {
    return this.failure === undefined;
  }

  writeFile(name: string, text: string) {
    const [path, bytes] = [Buffer.from(name), Buffer.from(text)];
    this.child.stdin.write(`file ${path.length} ${bytes.length}\n`);
    this.child.stdin.write(Buffer.concat([path, bytes]));
  }

  async run(
    user: "builder" | "runner",
    command: readonly string[],
    input: string,
    limits: ProgramLimits,
  ): Promise<ProgramResult> {
    const args = Buffer.from(command.map((part) => `${part}\0`).join(""));
    const bytes = Buffer.from(input);
    this.child.stdin.write(
      `${[
        "run",
        user[0],
        limits.cpuMs,
        limits.cpuMs * WALL_FACTOR + WALL_SPARE_MS,
        limits.memoryKb,
        limits.outputBytes,
        args.length,
        bytes.length,
      ].join(" ")}\n`,
    );
    this.child.stdin.write(Buffer.concat([args, bytes]));

    const parts = (await this.line()).split(" ");
    const [exitCode, signal, cpuMs, wallMs, memoryKb] = parts
      .slice(0, 5)
      .map(Number) as [number, number, number, number, number];
    const [, , , , , reason, stdoutLength, stderrLength] = parts;
    const stdout = await this.take(Number(stdoutLength));
    const stderr = await this.take(Number(stderrLength));
    return {
      exitCode,
      signal,
      cpuMs,
      wallMs,
      memoryKb,
      reason: reason === "-" ? null : (reason as ProgramResult["reason"]),
      stdout: stdout.toString(),
      stderr: stderr.toString(),
    };
  }

  close() {
    this.failure ??= new Error("the container was closed");
    this.child.kill("SIGKILL");
    // The client is gone at once, the container needs its own order.
    spawn("docker", ["kill", this.name], { stdio: "ignore" }).on(
      "error",
      () => undefined,
    );
  }

  private async until(isThere: () => boolean) {
    while (!isThere()) {
      if (this.failure) throw this.failure;
      await new Promise<void>((resolve) => (this.wake = resolve));
    }
  }

  private async line(): Promise<string> {
    await this.until(() => this.received.includes(10));
    const end = this.received.indexOf(10);
    const line = this.received.subarray(0, end).toString();
    this.received = this.received.subarray(end + 1);
    return line;
  }

  private async take(length: number): Promise<Buffer> {
    await this.until(() => this.received.length >= length);
    const bytes = this.received.subarray(0, length);
    this.received = this.received.subarray(length);
    return bytes;
  }
}
