"use client";

import { Ellipsis } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { Input } from "@tutly/ui/input";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

import { canFormat, formatCode } from "../ide/format";
import type { useFiles } from "../ide/useFiles";

type Files = ReturnType<typeof useFiles>;
type Asking = "new" | "rename";

/** With its folder only when another file has the same name. */
function shortName(path: string, paths: string[]) {
  const name = path.split("/").pop()!;
  const isTwice = paths.some(
    (other) => other !== path && other.endsWith(`/${name}`),
  );
  return isTwice ? path.slice(1) : name;
}

const asPath = (name: string) =>
  `/${name.trim().replace(/^\/+/, "").replace(/\s+/g, "-")}`;

/** Every file one tap away, and what can be done with the open one. */
export function FileRow({
  files,
  paths,
  path,
  onOpen,
  canChange,
  canWrite,
}: {
  files: Files;
  paths: string[];
  path: string;
  onOpen: (path: string) => void;
  /** Whether files can be added, renamed and deleted. */
  canChange: boolean;
  canWrite: boolean;
}) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [path]);

  const code = files.files[path]?.code ?? "";
  const tidy = async () => {
    const tidied = await formatCode(code, path);
    if (tidied === null) toast.failed("tidy up this file");
    else if (tidied !== code) files.updateCode(path, tidied);
  };
  const remove = () => {
    const next = paths.find((other) => other !== path);
    if (!next) return;
    onOpen(next);
    files.deleteFile(path);
    toast.done(`${shortName(path, paths)} is deleted`, {
      undo: () => files.addFile(path, code),
    });
  };
  const finish = (name: string) => {
    const to = asPath(name);
    if (asking === "new") files.addFile(to);
    else files.renameFile(path, to);
    onOpen(to);
    setAsking(null);
  };

  return (
    <div className="flex shrink-0 items-center">
      <div
        ref={row}
        role="tablist"
        aria-label="Files"
        className="flex min-w-0 flex-1 gap-1 overflow-x-auto px-2.5 py-2"
      >
        {paths.map((other) => (
          <button
            key={other}
            type="button"
            role="tab"
            aria-selected={other === path}
            onClick={() => onOpen(other)}
            className={cn(
              "text-muted-foreground text-small h-8.5 shrink-0 cursor-pointer rounded-full px-3 font-medium",
              other === path && "bg-track text-foreground",
            )}
          >
            {shortName(other, paths)}
          </button>
        ))}
      </div>
      {(canChange || canWrite) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground mr-1.5"
              aria-label="More about this file"
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canWrite && canFormat(path) && (
              <DropdownMenuItem onSelect={() => void tidy()}>
                Tidy up the code
              </DropdownMenuItem>
            )}
            {canChange && (
              <>
                <DropdownMenuItem onSelect={() => setAsking("new")}>
                  New file
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAsking("rename")}>
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem disabled={paths.length < 2} onSelect={remove}>
                  Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {asking && (
        <AskName
          title={asking === "new" ? "New file" : "Rename"}
          action={asking === "new" ? "Add" : "Rename"}
          name={asking === "new" ? "" : path.slice(1)}
          isTaken={(name) =>
            asPath(name) !== path && asPath(name) in files.files
          }
          onDone={finish}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}

function AskName({
  title,
  action,
  name: before,
  isTaken,
  onDone,
  onClose,
}: {
  title: string;
  action: string;
  name: string;
  isTaken: (name: string) => boolean;
  onDone: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(before);
  const isComplete = /[^/\s]$/.test(name.trim());
  const taken = isComplete && isTaken(name);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (isComplete && !taken) onDone(name);
          }}
          className="grid gap-4"
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="sr-only">
              The name of the file, with its ending
            </DialogDescription>
          </DialogHeader>
          <div>
            <Input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="about.html"
              aria-label="Name of the file"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {taken && (
              <p role="alert" className="text-danger text-small mt-1.5">
                There is a file with this name already.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!isComplete || taken}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
