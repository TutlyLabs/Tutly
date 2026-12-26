"use client";

import dynamic from "next/dynamic";
import { FileText, Link2, Video } from "lucide-react";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { cn } from "@tutly/utils";

import type { Attachment } from "./class-details";

const ContentPreview = dynamic(() => import("@/components/ContentPreview"));

/** Slides, starter code or a text of a class. */
export function ClassFile({ file }: { file: Attachment }) {
  const Icon =
    file.attachmentType === "ZOOM"
      ? Video
      : file.attachmentType === "GITHUB"
        ? Link2
        : FileText;
  const row = "flex items-center gap-2.5 py-2";
  const content = (
    <>
      <Icon className="text-muted-foreground size-4.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-[550]">{file.title}</span>
      <span className="text-muted-foreground shrink-0 text-[0.8125rem]">
        {kindOf(file)}
      </span>
    </>
  );
  if (hasText(file)) {
    return (
      <Dialog>
        <DialogTrigger
          className={cn(
            row,
            "w-full cursor-pointer rounded-lg text-left underline-offset-4 hover:underline",
          )}
        >
          {content}
        </DialogTrigger>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{file.title}</DialogTitle>
          </DialogHeader>
          <ContentPreview
            plain
            content={file.details ?? ""}
            jsonContent={file.detailsJson}
          />
          {file.link && (
            <Button asChild variant="secondary" className="justify-self-start">
              <a href={file.link} target="_blank" rel="noopener noreferrer">
                Open the link
              </a>
            </Button>
          )}
        </DialogContent>
      </Dialog>
    );
  }
  return file.link ? (
    <a
      href={file.link}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(row, "rounded-lg underline-offset-4 hover:underline")}
    >
      {content}
    </a>
  ) : (
    <span className={row}>{content}</span>
  );
}

/** The editor stores an empty text as a document without any words. */
const hasText = ({ details, detailsJson }: Attachment) =>
  !!details?.trim() ||
  /"type":"(text|image)"/.test(JSON.stringify(detailsJson ?? null));

function kindOf({ attachmentType, link }: Attachment) {
  if (attachmentType === "GITHUB") return "GitHub";
  if (attachmentType === "ZOOM") return "Zoom";
  const extension = /\.([a-z0-9]{2,4})(?:[?#]|$)/i.exec(
    link?.split("/").pop() ?? "",
  )?.[1];
  return extension?.toUpperCase() ?? (link ? "Link" : "Text");
}
