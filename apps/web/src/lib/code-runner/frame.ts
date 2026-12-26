/**
 * Starts code in a closed frame: another origin, no sign-in, no network. Code
 * of a student can so be opened by a mentor without acting in their name.
 */

const POLICY =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:";

/** An old phone needs a moment for a worker; that is not the code's fault. */
const START_MS = 5000;

const FRAME_SCRIPT = `
onmessage = ({ ports: [port] }) => {
  let worker, timer;
  const stop = () => { clearTimeout(timer); if (worker) worker.terminate(); worker = null; };
  port.onmessage = ({ data }) => {
    stop();
    if (!data) return;
    const id = data.id;
    const url = URL.createObjectURL(new Blob([data.source], { type: "text/javascript" }));
    const send = (message) => port.postMessage({ id, message });
    const end = (message) => { stop(); URL.revokeObjectURL(url); send(message); };
    try { worker = new Worker(url); } catch (error) { return end({ kind: "unavailable" }); }
    const wait = (ms) => { clearTimeout(timer); timer = setTimeout(() => end({ kind: "timeout" }), ms); };
    wait(data.timeoutMs + ${START_MS});
    worker.onmessage = (event) => {
      const kind = event.data && event.data.kind;
      if (kind === "started") wait(data.timeoutMs);
      else if (kind === "done") end(event.data);
      else send(event.data);
    };
    worker.onerror = (event) => { event.preventDefault(); end({ kind: "broken", message: event.message || "", line: event.lineno || 0 }); };
    worker.postMessage(data.input);
  };
  port.postMessage({ ready: true });
};`;

export type WorkerMessage =
  /** What a worker of ours says on the way. */
  | { kind: "said"; value: unknown }
  | { kind: "done"; value: unknown }
  | { kind: "timeout" }
  /** The code itself could not even be read, or threw where nobody caught it. */
  | { kind: "broken"; message: string; line: number }
  /** This browser cannot do it. */
  | { kind: "unavailable" };

export interface WorkerJob {
  source: string;
  input: unknown;
  /** From when the worker says "started". */
  timeoutMs: number;
  onSaid?: (value: unknown) => void;
}

export type StartWorker = (
  job: WorkerJob,
) => Promise<Exclude<WorkerMessage, { kind: "said" }>>;

const FRAME_START_MS = 4000;

function openFrame(): Promise<MessagePort | null> {
  const frame = document.createElement("iframe");
  frame.sandbox.add("allow-scripts");
  frame.hidden = true;
  frame.title = "Runs your code";
  frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="${POLICY}"><script>${FRAME_SCRIPT}</script>`;
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => resolve(null), FRAME_START_MS);
    port1.onmessage = () => {
      clearTimeout(timer);
      resolve(port1);
    };
    frame.onload = () => frame.contentWindow?.postMessage(null, "*", [port2]);
    document.body.append(frame);
  });
}

let frame: Promise<MessagePort | null> | undefined;
let lastId = 0;

/** One worker at a time: a new one ends the one before. */
export const startWorker: StartWorker = async ({
  source,
  input,
  timeoutMs,
  onSaid,
}) => {
  const port = await (frame ??= openFrame());
  if (!port) return { kind: "unavailable" };
  const id = ++lastId;
  return new Promise((resolve) => {
    port.onmessage = ({
      data,
    }: MessageEvent<{ id: number; message: WorkerMessage }>) => {
      if (data.id !== id) return;
      if (data.message.kind === "said") onSaid?.(data.message.value);
      else resolve(data.message);
    };
    port.postMessage({ id, source, input, timeoutMs });
  });
};

/** Ends whatever is running. Its promise never settles. */
export const stopWorker = async () => (await frame)?.postMessage(null);
