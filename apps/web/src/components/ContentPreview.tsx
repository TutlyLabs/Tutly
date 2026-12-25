"use client";

import { lazy } from "@/lib/lazy";

const loading = (
  <div className="border-primary/20 bg-primary/5 flex min-h-[150px] items-center justify-center rounded-md border-2 border-dashed">
    <div className="text-primary flex flex-col items-center gap-3">
      <div className="border-primary h-6 w-6 animate-spin rounded-full border-2 border-t-transparent"></div>
      <span className="text-sm font-medium">Loading content...</span>
    </div>
  </div>
);

const RichTextEditor = lazy(() => import("./editor/RichTextEditor"), loading);
const MarkdownPreview = lazy(() => import("./MarkdownPreview"), loading);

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
  if (jsonContent && typeof jsonContent === "object") {
    return (
      <div className="w-full">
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
