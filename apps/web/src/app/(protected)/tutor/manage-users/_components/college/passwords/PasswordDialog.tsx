"use client";

import { Copy } from "lucide-react";

import { firstName } from "@/lib/first-name";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { toast } from "@tutly/ui/toast";

/** The first password of one person. It does not close by a click beside it. */
export function PasswordDialog({
  title,
  name,
  password,
  onClose,
  children,
}: {
  title: string;
  name: string;
  password: string;
  onClose: () => void;
  /** Beside "Done". */
  children?: React.ReactNode;
}) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      toast.copied("password");
    } catch (error) {
      toast.failed("copy it", error);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="pr-8">{title}</DialogTitle>
          <DialogDescription>
            Send this first password to {firstName(name)}. It works once, and
            you see it only now.
          </DialogDescription>
        </DialogHeader>
        <div className="bg-soft flex items-center justify-between gap-3 rounded-xl py-2 pr-2 pl-4">
          <code className="font-mono text-[1.1875rem] font-semibold whitespace-nowrap select-all">
            {password}
          </code>
          <Button
            variant="secondary"
            size="sm"
            className="bg-track"
            onClick={() => void copy()}
          >
            <Copy />
            Copy
          </Button>
        </div>
        <div className="flex gap-2 max-sm:*:flex-1">
          <Button onClick={onClose}>Done</Button>
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
