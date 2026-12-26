import { toast } from "@tutly/ui/toast";

import { ALLOWED_MIMES, MAX_BYTES } from "./transfer";

export interface Target {
  videoId: string;
  uploadUrl: string;
}

/** What an upload needs from the server. */
export interface UploadServer {
  request: (file: File) => Promise<Target>;
  /** Sends the bytes. `onProgress` gets all bytes that arrived so far. */
  transfer: (
    file: File,
    target: Target,
    onProgress: (loaded: number, bytesPerSec: number) => void,
    signal: AbortSignal,
  ) => Promise<void>;
  /** Hands the file to the video worker. */
  complete: (videoId: string) => Promise<unknown>;
  /** Deletes a video that belongs to no class. */
  abandon: (videoId: string) => Promise<unknown>;
}

export interface VideoUpload {
  id: string;
  name: string;
  size: number;
  loaded: number;
  /** 0 until it is known. */
  bytesPerSec: number;
  state: "RUNNING" | "DONE" | "FAILED";
  /** Known after the first answer of the server. */
  videoId: string | null;
  /** "class 53", once a class has the video. */
  usedBy: string | null;
}

interface Job {
  file: File;
  server: UploadServer;
  target: Target | null;
  isSent: boolean;
  stop: AbortController;
}

/** Why a file cannot be uploaded, or `null`. */
export function refusal(file: Pick<File, "type" | "size">) {
  if (!ALLOWED_MIMES.includes(file.type))
    return "Tutly cannot read this file. MP4, MOV, MKV and WebM work.";
  return file.size > MAX_BYTES ? "This video is larger than 5 GB." : null;
}

/**
 * Uploads of this browser tab. They live outside the pages, so that a class can
 * be added while its video is still on the way.
 */
export function createUploads() {
  let uploads: readonly VideoUpload[] = [];
  const jobs = new Map<string, Job>();
  const watchers = new Set<() => void>();

  const set = (next: readonly VideoUpload[]) => {
    uploads = next;
    watchers.forEach((watcher) => watcher());
  };
  const patch = (id: string, change: Partial<VideoUpload>) =>
    set(uploads.map((one) => (one.id === id ? { ...one, ...change } : one)));
  const find = (id: string) => uploads.find((one) => one.id === id);
  const forget = (id: string) => {
    jobs.delete(id);
    set(uploads.filter((one) => one.id !== id));
  };

  const run = async (id: string) => {
    const job = jobs.get(id)!;
    const { file, server, stop } = job;
    try {
      job.target ??= await server.request(file);
      const { videoId } = job.target;
      // Somebody took the file away while the server answered.
      if (stop.signal.aborted) {
        await server.abandon(videoId).catch(() => undefined);
        return;
      }
      patch(id, { videoId });
      if (!job.isSent) {
        await server.transfer(
          file,
          job.target,
          (loaded, now) => {
            const before = find(id)?.bytesPerSec ?? 0;
            // The speed jumps, and with it the minutes that are left.
            const bytesPerSec = before === 0 ? now : before * 0.8 + now * 0.2;
            patch(id, { loaded, bytesPerSec });
          },
          stop.signal,
        );
        job.isSent = true;
      }
      await server.complete(videoId);
      patch(id, { state: "DONE", loaded: file.size });
      const usedBy = find(id)?.usedBy;
      if (usedBy) toast.done(`The video of ${usedBy} is uploaded`);
    } catch (error) {
      if (stop.signal.aborted) return;
      patch(id, { state: "FAILED" });
      const usedBy = find(id)?.usedBy;
      // In the form it stands beside the file.
      if (usedBy)
        toast.failed(`upload the video of ${usedBy}`, error, () => retry(id));
    }
  };

  const retry = (id: string) => {
    if (find(id)?.state !== "FAILED") return;
    patch(id, { state: "RUNNING", bytesPerSec: 0 });
    void run(id);
  };

  return {
    list: () => uploads,
    watch(watcher: () => void) {
      watchers.add(watcher);
      return () => void watchers.delete(watcher);
    },
    isRunning: () => uploads.some(({ state }) => state === "RUNNING"),
    start(file: File, server: UploadServer) {
      const id = crypto.randomUUID();
      jobs.set(id, {
        file,
        server,
        target: null,
        isSent: false,
        stop: new AbortController(),
      });
      set([
        ...uploads,
        {
          id,
          name: file.name,
          size: file.size,
          loaded: 0,
          bytesPerSec: 0,
          state: "RUNNING",
          videoId: null,
          usedBy: null,
        },
      ]);
      void run(id);
      return id;
    },
    retry,
    /** From now on it goes on without the form. */
    use: (id: string, usedBy: string) => patch(id, { usedBy }),
    /** The file was taken away, or the form was left without a class. */
    cancel(id: string) {
      const job = jobs.get(id);
      const upload = find(id);
      if (!job || !upload || upload.usedBy) return;
      job.stop.abort();
      // A finished one is with the worker already.
      if (upload.videoId && upload.state !== "DONE")
        void job.server.abandon(upload.videoId).catch(() => undefined);
      forget(id);
    },
  };
}

export const uploads = createUploads();
