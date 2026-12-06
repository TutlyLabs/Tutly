"use client";

import React, { useState } from "react";
import { IoCloudUploadOutline } from "react-icons/io5";
import { Skeleton } from "@tutly/ui/skeleton";

interface FileData {
  path: string;
  content: string;
}

const imagExtensions = [
  "jpg",
  "jpeg",
  "png",
  "gif",
  "svg",
  "webp",
  "bmp",
  "ico",
  "tiff",
];

const FolderUpload = ({
  setFilesObj,
}: {
  setFilesObj: (filesObj: Record<string, string>) => void;
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const items = e.target.files;
    if (items) {
      setIsLoading(true);
      await processFiles(items);
      setIsLoading(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const items = e.dataTransfer.items;
    if (items) {
      setIsLoading(true);
      await processDataTransferItems(items);
      setIsLoading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const processDataTransferItems = async (items: DataTransferItemList) => {
    const fileArray: FileData[] = [];
    const filesObj: Record<string, string> = {};
    for (const item of Array.from(items)) {
      const entry = item.webkitGetAsEntry();
      if (entry) {
        await traverseFileTree(entry, "", fileArray);
      }
    }

    for (const file of fileArray) {
      filesObj[file.path] = file.content;
    }

    const filesObjWithoutFolderName: Record<string, string> = {};

    for (const key in filesObj) {
      const newKey = key.split("/").slice(1).join("/");
      filesObjWithoutFolderName[newKey] = filesObj[key]!;
    }

    setFilesObj(filesObjWithoutFolderName);
  };

  const processFiles = async (files: FileList) => {
    const fileArray: FileData[] = [];
    const filesObj: Record<string, string> = {};
    for (const file of Array.from(files)) {
      const filePath = file.webkitRelativePath || file.name;

      // Skip node_modules folder, .git folder, .DS_Store. //todo: add more
      if (
        filePath.includes("node_modules") ||
        filePath.includes(".git/") ||
        filePath.includes(".DS_Store")
      ) {
        continue;
      }

      // Skip image files
      if (imagExtensions.some((ext) => filePath.endsWith(ext))) {
        continue;
      }

      const content = await readFileContent(file);
      fileArray.push({ path: filePath, content });
      filesObj[filePath] = content;
    }

    const filesObjWithoutFolderName: Record<string, string> = {};

    for (const key in filesObj) {
      const newKey = key.split("/").slice(1).join("/");
      filesObjWithoutFolderName[newKey] = filesObj[key]!;
    }

    setFilesObj(filesObjWithoutFolderName);
  };

  const traverseFileTree = async (
    item: any,
    path: string,
    fileArray: FileData[],
  ) => {
    if (item.isFile) {
      const file = await new Promise<File>((resolve) => item.file(resolve));
      // Skip node_modules folder, .git folder, .DS_Store. //todo: add more
      if (
        path.includes("node_modules") ||
        path.includes(".git/") ||
        path.includes(".DS_Store") ||
        file.name.includes(".DS_Store")
      ) {
        return;
      }

      // Skip image files
      if (imagExtensions.some((ext) => file.name.endsWith(ext))) {
        return;
      }

      const content = await readFileContent(file);
      fileArray.push({ path: path + file.name, content });
    } else if (item.isDirectory) {
      const dirReader = item.createReader();
      const entries = await new Promise<any[]>((resolve) =>
        dirReader.readEntries(resolve),
      );
      for (const entry of entries) {
        await traverseFileTree(entry, path + item.name + "/", fileArray);
      }
    }
  };

  const readFileContent = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsText(file);
    });
  };

  return (
    <div>
      <div className="flex flex-col items-center">
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => inputRef.current?.click()}
          className={`group flex w-full max-w-xl cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center transition-colors ${
            isDragging
              ? "border-primary bg-primary/10"
              : "border-border bg-card hover:border-foreground/20 hover:bg-muted/60"
          }`}
        >
          <div className="bg-primary/10 text-primary grid size-11 place-items-center rounded-xl">
            <IoCloudUploadOutline className="size-5" />
          </div>

          <label
            htmlFor="fileInput"
            className="text-foreground cursor-pointer text-sm font-semibold"
          >
            {isDragging
              ? "Drop the React folder here"
              : "Drag and drop a React project folder, or click to browse"}
            <input
              id="fileInput"
              type="file"
              {...({ webkitdirectory: true } as any)}
              webkitdirectory="true"
              className="hidden"
              onChange={handleFileSelect}
              ref={inputRef}
            />
          </label>
        </div>
      </div>

      {isLoading && (
        <div className="bg-background/80 fixed inset-0 z-50 flex items-center justify-center">
          <div className="bg-card rounded-xl border p-6 shadow-xl">
            <div className="space-y-4">
              <Skeleton className="mx-auto h-12 w-12 rounded-full" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FolderUpload;
