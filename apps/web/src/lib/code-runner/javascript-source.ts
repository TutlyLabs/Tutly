/**
 * The worker for JavaScript. It behaves like Node for what exercises use:
 * standard input, `console.log`, `readline`, timers and `process`. Whatever it
 * does not know ends with "elsewhere", and the server runs the code instead, so
 * a student never sees another result here than after handing in.
 */
export const JAVASCRIPT_SOURCE = String.raw`
"use strict";
const ELSEWHERE = { elsewhere: true };
const elsewhere = () => { post({ kind: "done", value: { elsewhere: true } }); throw ELSEWHERE; };
const post = self.postMessage.bind(self);
const realTimeout = self.setTimeout.bind(self);
const realClear = self.clearTimeout.bind(self);

let limit = 0, size = 0, waiting = "", errors = "", isOver = false, sentAt = -Infinity;
const write = (text) => {
  if (isOver) return;
  waiting += text;
  size += text.length;
  if (size > limit) finish({ isTooMuch: true });
  else if (waiting.length > 8192 || performance.now() - sentAt > 50) flush();
};
const flush = () => { if (waiting) post({ kind: "said", value: waiting }); waiting = ""; sentAt = performance.now(); };
const finish = (value) => {
  if (isOver) throw ELSEWHERE;
  flush();
  isOver = true;
  post({ kind: "done", value: { stderr: errors, ...value } });
  throw ELSEWHERE;
};

const MAX_SIMPLE = 6;
const quote = (text) => {
  const by = !text.includes("'") ? "'" : !text.includes('"') ? '"' : !text.includes("\u0060") ? "\u0060" : elsewhere();
  if (/[\\\u0000-\u001f\u007f-\u009f]/.test(text)) elsewhere();
  return by + text + by;
};
const plain = (value) => {
  switch (typeof value) {
    case "string": return quote(value);
    case "number": return Object.is(value, -0) ? "-0" : String(value);
    case "bigint": return value + "n";
    case "boolean": case "undefined": return String(value);
  }
  return value === null ? "null" : elsewhere();
};
const show = (value) => {
  if (value === null || typeof value !== "object") return plain(value);
  const isList = Array.isArray(value);
  const prototype = Object.getPrototypeOf(value);
  if (isList ? prototype !== Array.prototype : prototype !== Object.prototype) elsewhere();
  const keys = Object.keys(value);
  if (Object.getOwnPropertySymbols(value).length > 0) elsewhere();
  if (isList && (keys.length !== value.length || value.length > MAX_SIMPLE)) elsewhere();
  if (keys.length === 0) return isList ? "[]" : "{}";
  const items = keys.map((key) => {
    const { get, value: item } = Object.getOwnPropertyDescriptor(value, key);
    if (get || (item !== null && typeof item === "object" && !(Array.isArray(item) && isList))) elsewhere();
    const text = item !== null && typeof item === "object" ? show(item) : plain(item);
    if (isList) return text;
    return (/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(key) ? key : quote(key)) + ": " + text;
  });
  const text = (isList ? "[ " : "{ ") + items.join(", ") + (isList ? " ]" : " }");
  return text.length > 72 ? elsewhere() : text;
};
const line = (values) => {
  if (values.length > 1 && typeof values[0] === "string" && values[0].includes("%")) elsewhere();
  return values.map((value) => (typeof value === "string" ? value : show(value))).join(" ") + "\n";
};
const log = (...values) => write(line(values));
const warn = (...values) => { errors += line(values); };
const nodeConsole = new Proxy({ log, info: log, debug: log, error: warn, warn }, {
  get: (known, name) => known[name] || elsewhere,
});

let stdin = "", files = {}, open = 0;
const later = (work) => { open++; realTimeout(() => { open--; guard(work); }, 0); };
const readFileSync = (path, how) => {
  const encoding = typeof how === "string" ? how : how && how.encoding;
  const isInput = path === 0 || path === "/dev/stdin";
  const text = isInput ? stdin : Object.hasOwn(files, path) ? files[path] : elsewhere();
  if (encoding) return /^utf-?8$/i.test(encoding) ? text : elsewhere();
  const bytes = new TextEncoder().encode(text);
  bytes.toString = () => text;
  return bytes;
};

const emitter = () => {
  const handlers = {};
  const on = (name, handler) => { (handlers[name] ||= []).push(handler); return self; };
  const self = { on, addListener: on, once: on, emit: (name, ...values) => (handlers[name] || []).forEach((handler) => handler(...values)) };
  return { self, handlers };
};
const makeStdin = () => {
  const { self, handlers } = emitter();
  let isRead = false;
  const start = () => {
    if (isRead) return;
    isRead = true;
    later(() => { if (stdin) self.emit("data", stdin); (handlers.readable || []).forEach((handler) => handler()); self.emit("end"); self.emit("close"); });
  };
  const on = self.on;
  let isTaken = false;
  Object.assign(self, {
    on: (name, handler) => { on(name, handler); if (name === "data" || name === "readable") start(); return self; },
    setEncoding: () => self, resume: () => { start(); return self; }, pause: () => self,
    read: () => { if (isTaken) return null; isTaken = true; return stdin || null; },
    fd: 0, isTTY: undefined,
    async *[Symbol.asyncIterator]() { if (stdin) yield stdin; },
  });
  return self;
};
const createInterface = () => {
  const { self, handlers } = emitter();
  const lines = stdin.split(/\r\n|\n|\r/);
  if (lines[lines.length - 1] === "") lines.pop();
  const asked = [];
  let isStarted = false, isClosed = false;
  const close = () => { if (!isClosed) { isClosed = true; self.emit("close"); } };
  const next = () => {
    if (isClosed) return;
    if (lines.length === 0) return close();
    const text = lines.shift();
    if (asked.length > 0) asked.shift()(text); else self.emit("line", text);
    later(next);
  };
  const start = () => { if (!isStarted) { isStarted = true; later(next); } };
  const on = self.on;
  return Object.assign(self, {
    on: (name, handler) => { on(name, handler); start(); return self; },
    question: (text, options, answer) => { write(text); asked.push(answer || options); start(); },
    close, setPrompt: () => {}, prompt: () => {}, pause: () => self, resume: () => self,
    async *[Symbol.asyncIterator]() { while (lines.length > 0 && !isClosed) yield lines.shift(); close(); },
  });
};

const EXIT = { exit: true };
const runScript = (code, options) => {
  const name = (options && options.filename) || "script.js";
  // A script of its own: what it declares is there for the next one.
  return (0, self.eval)(code + "\n//# sourceURL=" + name);
};
const nodeProcess = {
  argv: ["node", "main.js"], env: {}, platform: "linux", exitCode: undefined,
  exit: (code) => { finish({ exitCode: code || nodeProcess.exitCode || 0 }); },
  stdout: { write: (text) => { write(typeof text === "string" ? text : elsewhere()); return true; } },
  stderr: { write: (text) => { errors += text; return true; } },
  nextTick: (work, ...values) => queueMicrotask(() => guard(() => work(...values))),
  hrtime: Object.assign(() => { const now = performance.now(); return [Math.floor(now / 1000), Math.floor((now % 1000) * 1e6)]; }, { bigint: () => BigInt(Math.round(performance.now() * 1e6)) }),
  memoryUsage: () => ({ heapUsed: 0, rss: 0 }), uptime: () => performance.now() / 1000,
  on: () => nodeProcess, once: () => nodeProcess,
};
const MODULES = {
  fs: { readFileSync },
  readline: { createInterface },
  vm: { runInThisContext: runScript },
};
const require = (name) => MODULES[String(name).replace(/^node:/, "")] || elsewhere();

const timers = new Map();
let lastTimer = 0;
const startTimer = (repeats) => (work, ms, ...values) => {
  const id = ++lastTimer;
  const tick = () => {
    if (!repeats) { timers.delete(id); open--; }
    guard(() => work(...values));
    if (repeats && timers.has(id)) timers.set(id, realTimeout(tick, ms));
  };
  open++;
  timers.set(id, realTimeout(tick, ms));
  return id;
};
const endTimer = (id) => { if (timers.has(id)) { realClear(timers.get(id)); timers.delete(id); open--; settle(); } };

const placeOf = (error) => {
  const match = /\b(main|solution)\.js:(\d+)/.exec(String((error && error.stack) || ""));
  return match ? { file: match[1] + ".js", line: Number(match[2]) } : undefined;
};
const crash = (error) => {
  const isError = error instanceof Error;
  errors += (errors && !errors.endsWith("\n") ? "\n" : "") + (isError ? String(error) : "Uncaught " + show(error));
  finish({ exitCode: 1, place: placeOf(error), isSyntax: error instanceof SyntaxError });
};
const guard = (work) => {
  if (isOver) return;
  try { work(); } catch (error) { if (error === ELSEWHERE) return; try { crash(error); } catch (_) {} return; }
  settle();
};
// Over once nothing is left that could still run.
const settle = () => realTimeout(() => { if (open === 0 && !isOver) try { finish({ exitCode: nodeProcess.exitCode || 0 }); } catch (_) {} }, 0);

self.addEventListener("unhandledrejection", (event) => { event.preventDefault(); if (event.reason !== ELSEWHERE) guard(() => { throw event.reason; }); });

self.onmessage = ({ data }) => {
  self.onmessage = null;
  post({ kind: "started" });
  ({ stdin, files, limit } = data);
  nodeProcess.stdin = makeStdin();
  const known = {
    require, process: nodeProcess, console: nodeConsole, global: self,
    setTimeout: startTimer(false), setInterval: startTimer(true), clearTimeout: endTimer, clearInterval: endTimer,
    setImmediate: (work, ...values) => { open++; realTimeout(() => { open--; guard(() => work(...values)); }, 0); },
  };
  for (const name of ["fetch", "XMLHttpRequest", "WebSocket", "importScripts", "postMessage", "close", "navigator", "location"]) known[name] = undefined;
  for (const name in known)
    try { Object.defineProperty(self, name, { value: known[name], writable: true, configurable: true }); } catch (_) {}
  const module = { exports: {} };
  // The wrapper of Node, on the first line, so that lines keep their numbers.
  guard(() => {
    const start = (0, self.eval)("(function (exports, require, module, __filename, __dirname) {" + files["main.js"] + "\n})\n//# sourceURL=main.js");
    start.call(module.exports, module.exports, require, module, "main.js", ".");
  });
};
`;
