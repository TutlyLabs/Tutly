"use client";

import { useState } from "react";

import { TextField } from "@/components/auth/fields";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";

const KINDS = [
  { name: "tutly", label: "From Tutly" },
  { name: "own", label: "From the college" },
] as const;
type Kind = (typeof KINDS)[number]["name"];

const PART = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

export function AddAddress({
  orgId,
  isOpen,
  onClose,
}: {
  orgId: string;
  isOpen: boolean;
  onClose: () => void;
}) {
  const utils = api.useUtils();
  const [kind, setKind] = useState<Kind>("tutly");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string>();
  const options = {
    onSuccess: async () => {
      toast.done(
        kind === "tutly"
          ? "The address is ready"
          : "Added. It works once the record is there",
      );
      setText("");
      onClose();
      await utils.superAdmin.invalidate();
    },
    onError: (error: { message: string; data?: { code: string } | null }) =>
      ["CONFLICT", "BAD_REQUEST"].includes(error.data?.code ?? "")
        ? setProblem("This address is taken.")
        : toast.failed("add the address", error),
  };
  const fromTutly = api.superAdmin.provisionSubdomain.useMutation(options);
  const own = api.superAdmin.addCustomDomain.useMutation(options);

  const add = () => {
    const typed = text.trim().toLowerCase();
    const parts = typed.split(".");
    const isRight =
      parts.every((part) => PART.test(part)) &&
      (kind === "tutly" ? parts.length === 1 : parts.length > 2);
    if (!isRight) {
      setProblem(
        kind === "tutly"
          ? "Use small letters, numbers and hyphens."
          : "Type a whole address, for example learn.lakeside.edu.",
      );
      return;
    }
    setProblem(undefined);
    if (kind === "tutly") fromTutly.mutate({ orgId, subdomain: typed });
    else own.mutate({ orgId, domain: typed });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add an address</DialogTitle>
          <DialogDescription>
            {kind === "tutly"
              ? "It works at once."
              : "Somebody at the college adds one line where they look after their website."}
          </DialogDescription>
        </DialogHeader>
        <TabRow<Kind>
          quiet
          label="Which kind"
          tabs={KINDS}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setProblem(undefined);
          }}
        />
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <TextField
            label="Address"
            name="address"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setProblem(undefined);
            }}
            note={
              kind === "tutly"
                ? `${text.trim().toLowerCase() || "lakeside"}.tutly.in`
                : "For example learn.lakeside.edu"
            }
            problem={problem}
          />
          <Button
            type="submit"
            className="w-fit"
            disabled={fromTutly.isPending || own.isPending}
          >
            Add
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
