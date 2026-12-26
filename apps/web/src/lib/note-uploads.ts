import type { NoteDraft } from "@/lib/note-draft";
import { type NoteFile, type NoteNode, pdfPages } from "@/lib/note-files";
import { smallerPicture } from "@/lib/smaller-picture";

export interface NoteUpload {
  id: string;
  name: string;
  /** The picture itself, to look at while it goes up. */
  preview: string | null;
  percent: number;
  state: "RUNNING" | "WAITING" | "FAILED";
}

interface Target {
  fileId: string;
  url: string;
}

/** What an upload needs from the server. */
export interface NoteServer {
  request: (
    file: File,
    options: { noteOf: string; isPublic: boolean },
  ) => Promise<Target>;
  transfer: (
    target: Target,
    file: File,
    onProgress: (share: number) => void,
  ) => Promise<void>;
  /** Answers with the address of a public file. */
  complete: (fileId: string) => Promise<string | null>;
}

export interface NoteUploadStart {
  file: File;
  /** The class, or whatever else the note belongs to. */
  noteOf: string;
  draft: NoteDraft;
  server: NoteServer;
  /** Known for a voice that was recorded here. */
  voice?: Pick<NoteFile, "seconds" | "peaks">;
}

interface Job extends NoteUploadStart {
  target: Target | null;
  requestedAt: number;
}

export const MAX_NOTE_FILE = 25 * 1024 * 1024;
/** The address to send a file to is good for an hour. */
const TARGET_MS = 50 * 60 * 1000;

/** What every browser can show. Anything else is a file. */
export const isPicture = ({ type }: Pick<File, "type">) =>
  /^image\/(jpeg|png|gif|webp|avif|svg\+xml)$/.test(type);
const canShrink = ({ type }: File) => /^image\/(jpeg|png|webp)$/.test(type);
const isSound = ({ type }: File) => type.startsWith("audio/");

const secondsOf = (file: File) =>
  new Promise<number | undefined>((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const end = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(audio.duration) ? audio.duration : undefined);
    };
    audio.onloadedmetadata = end;
    audio.onerror = end;
    audio.src = url;
  });

async function describe({
  file,
  voice,
}: Job): Promise<Omit<NoteFile, "fileId">> {
  const { name, size } = file;
  if (voice || isSound(file)) {
    const known = voice ?? { seconds: await secondsOf(file) };
    return { name, size, kind: "VOICE", ...known };
  }
  const pages = name.toLowerCase().endsWith(".pdf")
    ? pdfPages(
        new TextDecoder("latin1").decode(
          await file.arrayBuffer().catch(() => new ArrayBuffer(0)),
        ),
      )
    : undefined;
  return { name, size, kind: "FILE", ...(pages && { pages }) };
}

/** Files on their way into a note. They go on when the page is left. */
export function createNoteUploads(isOnline = () => navigator.onLine) {
  let uploads: readonly NoteUpload[] = [];
  const jobs = new Map<string, Job>();
  const watchers = new Set<() => void>();
  const arrived = new Map<string, NoteNode>();

  const set = (next: readonly NoteUpload[]) => {
    uploads = next;
    watchers.forEach((watcher) => watcher());
  };
  const patch = (id: string, change: Partial<NoteUpload>) =>
    set(uploads.map((one) => (one.id === id ? { ...one, ...change } : one)));
  const find = (id: string) => uploads.find((one) => one.id === id);
  const forget = (id: string) => {
    const preview = find(id)?.preview;
    if (preview) URL.revokeObjectURL(preview);
    jobs.delete(id);
    set(uploads.filter((one) => one.id !== id));
  };

  const send = async (id: string, job: Job): Promise<NoteNode> => {
    const { server, noteOf } = job;
    const asPicture = isPicture(job.file);
    if (job.target && Date.now() - job.requestedAt > TARGET_MS)
      job.target = null;
    if (!job.target) {
      if (canShrink(job.file)) job.file = await smallerPicture(job.file);
      job.requestedAt = Date.now();
      job.target = await server.request(job.file, {
        noteOf,
        isPublic: asPicture,
      });
    }
    const { fileId } = job.target;
    await server.transfer(job.target, job.file, (share) =>
      patch(id, { percent: Math.floor(share * 100) }),
    );
    const url = await server.complete(fileId);
    if (asPicture) {
      if (!url) throw new Error("A picture needs an address");
      return { type: "image", attrs: { src: url } };
    }
    const file: NoteFile = { fileId, ...(await describe(job)) };
    return { type: "noteFile", attrs: { file } };
  };

  const run = async (id: string) => {
    const job = jobs.get(id);
    if (!job) return;
    if (!isOnline()) return patch(id, { state: "WAITING" });
    patch(id, { state: "RUNNING", percent: 0 });
    try {
      const node = await send(id, job);
      arrived.set(id, node);
      job.draft.settle(id, node);
      forget(id);
    } catch {
      patch(id, { state: isOnline() ? "FAILED" : "WAITING" });
    }
  };

  return {
    list: () => uploads,
    find,
    watch(watcher: () => void) {
      watchers.add(watcher);
      return () => void watchers.delete(watcher);
    },
    start(start: NoteUploadStart) {
      const id = crypto.randomUUID();
      const { file, draft } = start;
      jobs.set(id, { ...start, target: null, requestedAt: 0 });
      set([
        ...uploads,
        {
          id,
          name: file.name,
          preview: isPicture(file) ? URL.createObjectURL(file) : null,
          percent: 0,
          state: "RUNNING",
        },
      ]);
      draft.add({ type: "noteFile", attrs: { file: null, upload: id } });
      void run(id);
      return id;
    },
    retry: run,
    /** The network is back. */
    goOn: () =>
      uploads
        .filter(({ state }) => state === "WAITING")
        .forEach(({ id }) => void run(id)),
    forget,
    /** What came of it. Undo can bring back a place whose file is long there. */
    arrived: (id: string) => arrived.get(id),
    /** The note that still waits for a file, to go on with it. */
    draftOf: (noteOf: string) =>
      [...jobs.values()].find((job) => job.noteOf === noteOf)?.draft,
  };
}
