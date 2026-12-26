import { loadWithRetry } from "@/lib/load-with-retry";

const LARGE = 2 * 1024 * 1024;

/** A photo from a phone is far larger than a screen needs. */
export async function smallerPicture(file: File): Promise<File> {
  if (file.size <= LARGE) return file;
  const { default: compress } = await loadWithRetry(
    () => import("browser-image-compression"),
  );
  return compress(file, {
    maxSizeMB: 2,
    maxWidthOrHeight: 1920,
    useWebWorker: true,
    initialQuality: 0.8,
  });
}
