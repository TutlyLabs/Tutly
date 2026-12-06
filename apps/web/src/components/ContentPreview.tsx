"use client";

import MarkdownPreview from "./MarkdownPreview";
import RichTextEditor from "./editor/RichTextEditor";
import { cn } from "@tutly/utils";
import { Skeleton } from "@tutly/ui/skeleton";
import React, { useState, useEffect } from "react";

interface ContentPreviewProps {
  content: string;
  jsonContent?: any;
  className?: string;
  hideAnchors?: boolean;
  fontSize?: "text-xs" | "text-sm" | "text-base" | "text-lg" | "text-xl";
}

const ContentPreview = ({
  content,
  jsonContent,
  className,
  hideAnchors = true,
  fontSize,
}: ContentPreviewProps) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (jsonContent && jsonContent !== null && typeof jsonContent === "object") {
    if (!mounted) {
      return (
        <div className={cn("w-full", className)}>
          <div
            className="min-h-[150px] space-y-3"
            role="status"
            aria-label="Loading content"
          >
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      );
    }

    return (
      <div className={cn("w-full")}>
        <RichTextEditor
          initialValue={jsonContent}
          onChange={() => {}}
          readonly={true}
          height="auto"
        />
      </div>
    );
  }

  return (
    <MarkdownPreview
      content={content}
      className={className}
      hideAnchors={hideAnchors}
      fontSize={fontSize}
    />
  );
};

export default ContentPreview;
