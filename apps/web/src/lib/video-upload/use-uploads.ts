"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import { useHasNoteUploads, useNoteUploadsGoOn } from "@/lib/use-note-uploads";
import { api } from "@/trpc/react";

import {
  MULTIPART_THRESHOLD,
  uploadFileMultipart,
  uploadWithProgress,
  type SignedPart,
} from "./transfer";
import { uploads, type UploadServer, type VideoUpload } from "./uploads";

const SIGNED_AT_ONCE = 100;
const none: readonly VideoUpload[] = [];

const useList = () =>
  useSyncExternalStore(uploads.watch, uploads.list, () => none);

export const useUpload = (id: string | null) =>
  useList().find((one) => one.id === id) ?? null;

/** The upload of a video, when it runs in this very tab. */
export const useUploadOf = (videoId: string) =>
  useList().find((one) => one.videoId === videoId) ?? null;

export function useStartUpload() {
  const { client, videos } = api.useUtils();
  const server = useMemo<UploadServer>(
    () => ({
      request: (file) =>
        client.videos.requestUpload.mutate({
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type,
        }),
      transfer: async (file, { videoId, uploadUrl }, onProgress, signal) => {
        const report = (loaded: number, _total: number, speed: number) =>
          onProgress(loaded, speed);
        if (file.size < MULTIPART_THRESHOLD)
          return uploadWithProgress(uploadUrl, file, report, signal);
        const { uploadId } = await client.videos.startMultipartUpload.mutate({
          videoId,
          mimeType: file.type,
        });
        try {
          const signParts = async (numbers: number[]) => {
            const signed: SignedPart[] = [];
            for (let i = 0; i < numbers.length; i += SIGNED_AT_ONCE) {
              const partNumbers = numbers.slice(i, i + SIGNED_AT_ONCE);
              const { urls } = await client.videos.signMultipartParts.mutate({
                videoId,
                uploadId,
                partNumbers,
              });
              signed.push(...urls);
            }
            return signed;
          };
          const parts = await uploadFileMultipart(
            file,
            { signParts },
            report,
            signal,
          );
          await client.videos.completeMultipartUpload.mutate({
            videoId,
            uploadId,
            parts,
          });
        } catch (error) {
          await client.videos.abortMultipartUpload
            .mutate({ videoId, uploadId })
            .catch(() => undefined);
          throw error;
        }
      },
      complete: async (videoId) => {
        await client.videos.uploadComplete.mutate({ videoId });
        void videos.getStatus.invalidate({ videoId });
      },
      abandon: (videoId) => client.videos.abandon.mutate({ videoId }),
    }),
    [client, videos],
  );
  return useCallback((file: File) => uploads.start(file, server), [server]);
}

/** Belongs in the layout: a closed tab would stop the upload. */
export function UploadGuard() {
  const hasVideo = useList().some(({ state }) => state === "RUNNING");
  const isRunning = useHasNoteUploads() || hasVideo;
  useNoteUploadsGoOn();
  useEffect(() => {
    if (!isRunning) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [isRunning]);
  return null;
}
