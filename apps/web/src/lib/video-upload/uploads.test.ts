import { beforeEach, describe, expect, it, vi } from "vitest";

import { currentToast } from "@tutly/ui/toast";

import {
  createUploads,
  refusal,
  type UploadServer,
  type VideoUpload,
} from "./uploads";
import { uploadShare, uploadWords, waitingWords } from "./words";

const MB = 1024 * 1024;
const file = { name: "session-53.mp4", type: "video/mp4", size: 100 * MB };
const settle = () => new Promise((done) => setTimeout(done, 0));

let send: { resolve: () => void; reject: (error: Error) => void };
let report: (loaded: number, bytesPerSec: number) => void;
let server: { [K in keyof UploadServer]: ReturnType<typeof vi.fn> };
let uploads: ReturnType<typeof createUploads>;
const start = () =>
  uploads.start(file as File, server as unknown as UploadServer);
const only = () => uploads.list()[0]!;

beforeEach(() => {
  uploads = createUploads();
  server = {
    request: vi.fn().mockResolvedValue({ videoId: "v1", uploadUrl: "/put" }),
    transfer: vi.fn(
      (_file, _target, onProgress) =>
        new Promise<void>((resolve, reject) => {
          report = onProgress;
          send = { resolve, reject };
        }),
    ),
    complete: vi.fn().mockResolvedValue({}),
    abandon: vi.fn().mockResolvedValue({}),
  };
});

describe("an upload", () => {
  it("goes on after the form is gone, and says when it is done", async () => {
    const id = start();
    await settle();
    expect(only()).toMatchObject({ state: "RUNNING", videoId: "v1" });
    report(25 * MB, 5 * MB);
    expect(uploadShare(only())).toBe(25);
    expect(uploadWords(only())).toBe("25.0 MB of 100.0 MB, less than a minute");

    uploads.use(id, "Class 53");
    // Leaving the form asks for this. The class needs the video now.
    uploads.cancel(id);
    expect(uploads.isRunning()).toBe(true);
    send.resolve();
    await settle();
    expect(server.complete).toHaveBeenCalledWith("v1");
    expect(server.abandon).not.toHaveBeenCalled();
    expect(only()).toMatchObject({ state: "DONE", loaded: file.size });
    expect(currentToast()?.words).toBe("The video of Class 53 is uploaded");
  });

  it("is taken back when no class needs it", async () => {
    const id = start();
    await settle();
    uploads.cancel(id);
    send.reject(new Error("aborted"));
    await settle();
    expect(uploads.list()).toEqual([]);
    expect(server.abandon).toHaveBeenCalledWith("v1");
    expect(server.complete).not.toHaveBeenCalled();
  });

  it("is taken back when that happens before the server has answered", async () => {
    const id = start();
    uploads.cancel(id);
    await settle();
    expect(server.abandon).toHaveBeenCalledWith("v1");
    expect(server.transfer).not.toHaveBeenCalled();
  });

  it("goes on with the same video after an interruption", async () => {
    uploads.use(start(), "Class 53");
    await settle();
    send.reject(new Error("network"));
    await settle();
    expect(only().state).toBe("FAILED");
    expect(currentToast()?.action?.label).toBe("Try again");

    void currentToast()!.action!.run();
    await settle();
    expect(only().state).toBe("RUNNING");
    server.complete.mockRejectedValueOnce(new Error("worker"));
    send.resolve();
    await settle();
    expect(only().state).toBe("FAILED");
    // Every byte has arrived, so only the last step is repeated.
    uploads.retry(only().id);
    await settle();
    expect(only().state).toBe("DONE");
    expect(server.request).toHaveBeenCalledTimes(1);
    expect(server.transfer).toHaveBeenCalledTimes(2);
    expect(server.complete).toHaveBeenCalledTimes(2);
  });

  it("refuses what cannot become a video", () => {
    expect(refusal(file)).toBeNull();
    expect(refusal({ type: "application/pdf", size: 1 })).toContain("MP4");
    expect(refusal({ ...file, size: 6 * 1024 * MB })).toContain("5 GB");
  });
});

describe("the words of an upload", () => {
  const upload = (change: Partial<VideoUpload>) =>
    ({
      size: 1.2 * 1024 ** 3,
      loaded: 0,
      bytesPerSec: 0,
      state: "RUNNING",
      ...change,
    }) as VideoUpload;

  it("names only the size until something has moved", () => {
    expect(uploadWords(upload({}))).toBe("1.2 GB");
    expect(uploadWords(upload({ loaded: 1024 ** 3 }))).toBe(
      "1.00 GB of 1.20 GB",
    );
  });

  it("says almost ready only after the upload", () => {
    expect(waitingWords(upload({ loaded: 1024 ** 3 }), "UPLOADING")).toBe(
      "Uploading, 83%",
    );
    expect(waitingWords(upload({ state: "FAILED" }), "UPLOADING")).toBe(
      "The upload was interrupted",
    );
    expect(waitingWords(null, "UPLOADING")).toBe("Uploading");
    expect(waitingWords(null, "PROCESSING")).toBe("Almost ready");
    expect(waitingWords(null, "FAILED")).toBe("It did not work");
  });
});
