export const ALLOWED_MIMES = [
  "video/mp4",
  "video/mpeg",
  "video/quicktime",
  "video/x-msvideo",
  "video/x-matroska",
  "video/webm",
];
export const MAX_BYTES = 5 * 1024 * 1024 * 1024;

export function uploadWithProgress(
  url: string,
  file: File,
  onProgress: (loaded: number, total: number, bytesPerSec: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let lastTs = Date.now();
    let lastLoaded = 0;
    xhr.open("PUT", url, true);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const now = Date.now();
      const dt = (now - lastTs) / 1000;
      const dBytes = e.loaded - lastLoaded;
      // Smoothed bps using EMA over short windows for less jitter
      const inst = dt > 0 ? dBytes / dt : 0;
      lastTs = now;
      lastLoaded = e.loaded;
      onProgress(e.loaded, e.total, inst);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else
        reject(new Error(`Upload failed: ${xhr.status} ${xhr.responseText}`));
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.onabort = () =>
      reject(new DOMException("Upload aborted", "AbortError"));
    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        return;
      }
      signal.addEventListener("abort", () => xhr.abort());
    }
    xhr.send(file);
  });
}

const PART_SIZE = 16 * 1024 * 1024;
const PART_PARALLELISM = 4;
const PART_RETRIES = 3;
export const MULTIPART_THRESHOLD = 50 * 1024 * 1024;

export interface SignedPart {
  partNumber: number;
  url: string;
}

interface UploadedPart {
  partNumber: number;
  etag: string;
}

function putPart(
  url: string,
  body: Blob,
  onChunk: (loaded: number) => void,
  signal?: AbortSignal,
): Promise<{ etag: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    let lastLoaded = 0;
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      onChunk(e.loaded - lastLoaded);
      lastLoaded = e.loaded;
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const etag = xhr.getResponseHeader("ETag") ?? "";
        resolve({ etag: etag.replace(/^"|"$/g, "") });
      } else {
        reject(new Error(`HTTP ${xhr.status}: ${xhr.responseText}`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.onabort = () =>
      reject(new DOMException("Upload aborted", "AbortError"));
    if (signal) {
      if (signal.aborted) {
        xhr.abort();
        return;
      }
      signal.addEventListener("abort", () => xhr.abort());
    }
    xhr.send(body);
  });
}

interface MultipartHandlers {
  signParts: (partNumbers: number[]) => Promise<SignedPart[]>;
}

export async function uploadFileMultipart(
  file: File,
  handlers: MultipartHandlers,
  onProgress: (loaded: number, total: number, bytesPerSec: number) => void,
  signal?: AbortSignal,
): Promise<UploadedPart[]> {
  const totalParts = Math.max(1, Math.ceil(file.size / PART_SIZE));
  const partNumbers = Array.from({ length: totalParts }, (_, i) => i + 1);

  const signed = await handlers.signParts(partNumbers);
  const urlByPart = new Map(signed.map((s) => [s.partNumber, s.url]));

  let totalLoaded = 0;
  let lastTs = Date.now();
  let lastLoaded = 0;
  const tick = (chunkBytes: number) => {
    totalLoaded += chunkBytes;
    const now = Date.now();
    const dt = (now - lastTs) / 1000;
    if (dt >= 0.25) {
      const inst = dt > 0 ? (totalLoaded - lastLoaded) / dt : 0;
      onProgress(totalLoaded, file.size, inst);
      lastTs = now;
      lastLoaded = totalLoaded;
    }
  };

  const queue: number[] = [...partNumbers];
  const results: UploadedPart[] = new Array(totalParts);

  async function worker(): Promise<void> {
    while (queue.length > 0) {
      if (signal?.aborted)
        throw new DOMException("Upload aborted", "AbortError");
      const partNumber = queue.shift()!;
      const url = urlByPart.get(partNumber);
      if (!url) throw new Error(`Missing presigned URL for part ${partNumber}`);
      const start = (partNumber - 1) * PART_SIZE;
      const end = Math.min(file.size, start + PART_SIZE);
      const blob = file.slice(start, end);

      let attempt = 0;
      while (true) {
        try {
          const { etag } = await putPart(url, blob, tick, signal);
          results[partNumber - 1] = { partNumber, etag };
          break;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError")
            throw err;
          attempt += 1;
          if (attempt > PART_RETRIES) throw err;
          await new Promise((r) =>
            setTimeout(r, 500 * 2 ** (attempt - 1) + Math.random() * 250),
          );
        }
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(PART_PARALLELISM, totalParts) }, () =>
      worker(),
    ),
  );

  // Final progress flush.
  onProgress(file.size, file.size, 0);
  return results.filter(Boolean);
}
