"use client";

import { createContext, useContext } from "react";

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

const Source = createContext("");

/** Takes about the same space as the formatted text that replaces it. */
const PlainText = () => (
  <div className="text-base break-words whitespace-pre-wrap">
    {useContext(Source)}
  </div>
);
const MarkdownPreview = lazy(() => import("./MarkdownPreview"), <PlainText />);

interface ContentPreviewProps {
  content: string;
  jsonContent?: any;
  className?: string;
  hideAnchors?: boolean;
  /** Without room around the text. */
  plain?: boolean;
  fontSize?: "text-xs" | "text-sm" | "text-base" | "text-lg" | "text-xl";
}

const ContentPreview = ({
  content,
  jsonContent,
  className,
  hideAnchors = true,
  plain,
  fontSize,
}: ContentPreviewProps) => {
  if (jsonContent && typeof jsonContent === "object") {
    return (
      <div className="w-full">
        <RichTextEditor
          initialValue={jsonContent}
          onChange={() => {}}
          readonly={true}
          plain={plain}
          height="auto"
        />
      </div>
    );
  }

  return (
    <Source.Provider value={content}>
      <MarkdownPreview
        content={content}
        className={className}
        hideAnchors={hideAnchors}
        fontSize={fontSize}
      />
    </Source.Provider>
  );
};

export default ContentPreview;
