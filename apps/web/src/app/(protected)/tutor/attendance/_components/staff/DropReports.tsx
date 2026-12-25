"use client";

import { useEffect, useRef, useState } from "react";
import { Files, Upload } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { RowMark } from "@tutly/ui/row";
import { cn } from "@tutly/utils";

const ACCEPT = ".csv,.xlsx,.xls";

export function FileInput({
  ref,
  multiple,
  onFiles,
}: {
  ref: React.Ref<HTMLInputElement>;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
}) {
  return (
    <input
      ref={ref}
      type="file"
      accept={ACCEPT}
      multiple={multiple}
      className="hidden"
      onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = "";
        if (files.length > 0) onFiles(files);
      }}
    />
  );
}

export function AddButton({
  label,
  onFiles,
}: {
  label: string;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        aria-label={label}
        onClick={() => input.current?.click()}
      >
        <Upload />
        Add
      </Button>
      <FileInput ref={input} multiple onFiles={onFiles} />
    </>
  );
}

/** Reports can be dropped anywhere on the page, not only on the dashed area. */
function useDrop(onFiles: (files: File[]) => void) {
  const [isOver, setIsOver] = useState(false);
  useEffect(() => {
    const hasFiles = (event: DragEvent) =>
      event.dataTransfer?.types.includes("Files") ?? false;
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsOver(true);
    };
    const leave = (event: DragEvent) => {
      if (event.relatedTarget === null) setIsOver(false);
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsOver(false);
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length > 0) onFiles(files);
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [onFiles]);
  return isOver;
}

export function DropReports({
  title,
  children,
  multiple,
  onFiles,
}: {
  title: string;
  children: React.ReactNode;
  multiple: boolean;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const isOver = useDrop(onFiles);
  return (
    <section
      data-slot="panel"
      className={cn(
        "bg-panel border-muted-foreground/45 rounded-panel flex flex-wrap items-center gap-3.5 border-[1.5px] border-dashed px-4 py-4.5 transition-colors duration-150 md:flex-nowrap md:gap-5 md:p-6",
        isOver && "border-foreground bg-track",
      )}
    >
      <RowMark className="bg-track text-foreground size-14 [&_svg]:size-6">
        <Files />
      </RowMark>
      <div className="min-w-0 flex-1 basis-[calc(100%-5rem)] md:basis-0">
        <h2 className="text-xl leading-tight font-[650] tracking-[-0.025em]">
          {title}
        </h2>
        <p className="text-muted-foreground mt-0.75 text-[0.90625rem] leading-[1.45]">
          {children}
        </p>
      </div>
      <Button className="max-md:w-full" onClick={() => input.current?.click()}>
        <Upload />
        {multiple ? "Choose files" : "Choose file"}
      </Button>
      <FileInput ref={input} multiple onFiles={onFiles} />
    </section>
  );
}
