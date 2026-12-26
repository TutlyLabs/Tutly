"use client";

import { FileType } from "@tutly/db/browser";
import { useState } from "react";
import { toast } from "@tutly/ui/toast";

import { loadWithRetry } from "@/lib/load-with-retry";
import { api } from "@/trpc/react";
import { getExtension } from "@/utils/file";

export type FileUploadOptions = {
  fileType: FileType;
  onUpload?: (file: {
    id: string;
    name: string;
    publicUrl: string | null;
  }) => Promise<void>;
  allowedExtensions?: string[];
  /** Everybody with the address can open it. A file in a note needs that. */
  isPublic?: boolean;
  /** The caller says itself that it failed. */
  isQuiet?: boolean;
};

export const isPublicFileTypes: FileType[] = [FileType.AVATAR];

const ExtImage: string[] = [
  "jpeg",
  "jpg",
  "png",
  "gif",
  "svg",
  "bmp",
  "webp",
  "jfif",
];

const MAX_IMAGE_SIZE = 2 * 1024 * 1024; // 2MB
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export const useFileUpload = (options: FileUploadOptions) => {
  const {
    fileType,
    onUpload,
    allowedExtensions,
    isPublic = true,
    isQuiet,
  } = options;
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);

  const { mutateAsync: createFile } =
    api.fileupload.createFileAndGetUploadUrl.useMutation();
  const { mutateAsync: markFileUploaded } =
    api.fileupload.markFileUploaded.useMutation();

  const uploadFile = async (file: File, associatingId?: string) => {
    setIsUploading(true);
    setUploadPercent(0);

    try {
      let fileToUpload = file;
      const ext: string = getExtension(file.name) || "";
      const extWithoutDot = ext.slice(1);

      if (
        allowedExtensions &&
        !allowedExtensions.includes(extWithoutDot.toLowerCase())
      ) {
        throw new Error(`File type not allowed: ${extWithoutDot}`);
      }

      const isImage = ExtImage.includes(extWithoutDot);

      if (isImage && file.size > MAX_IMAGE_SIZE) {
        const compressionOptions = {
          maxSizeMB: 2,
          maxWidthOrHeight: 1920,
          useWebWorker: true,
          initialQuality: 0.8,
        };
        const { default: imageCompression } = await loadWithRetry(
          () => import("browser-image-compression"),
        );
        fileToUpload = await imageCompression(file, compressionOptions);
      } else if (!isImage && file.size > MAX_FILE_SIZE) {
        throw new Error("Files must not exceed 10MB");
      }

      const result = await createFile({
        name: fileToUpload.name,
        fileType,
        associatingId,
        isPublic,
        mimeType: fileToUpload.type,
      });

      if (!result) throw new Error("Failed to create file");
      const { signedUrl, file: uploadedFile } = result;

      if (!signedUrl || !uploadedFile)
        throw new Error("Failed to get upload URL");

      const { default: axios } = await loadWithRetry(() => import("axios"));
      await axios.put(signedUrl, fileToUpload, {
        headers: { "Content-Type": fileToUpload.type },
        onUploadProgress: (progressEvent: {
          loaded: number;
          total?: number;
        }) => {
          if (progressEvent.total) {
            const percent = Math.round(
              (progressEvent.loaded * 100) / progressEvent.total,
            );
            setUploadPercent(percent);
          }
        },
      });

      const updatedFile = await markFileUploaded({
        fileId: uploadedFile.id,
      });

      if (!updatedFile) throw new Error("Failed to mark file as uploaded");

      if (onUpload) {
        await onUpload(updatedFile);
      }
      return updatedFile;
    } catch (error) {
      if (!isQuiet) toast.failed("upload the file", error);
      return null;
    } finally {
      setIsUploading(false);
      setUploadPercent(null);
    }
  };

  return {
    uploadFile,
    uploadPercent,
    isUploading,
  };
};
