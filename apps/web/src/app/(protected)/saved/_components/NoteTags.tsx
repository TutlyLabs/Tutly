"use client";

import { useId, useState } from "react";
import { Plus, X } from "lucide-react";

import { api } from "@/trpc/react";
import { Input } from "@tutly/ui/input";
import { toast } from "@tutly/ui/toast";

export function NoteTags({
  objectId,
  tags: saved,
  knownTags,
}: {
  objectId: string;
  tags: string[];
  /** Offered while somebody types. */
  knownTags: string[];
}) {
  const id = useId();
  const utils = api.useUtils();
  const [tags, setTags] = useState(saved);
  const [isAdding, setIsAdding] = useState(false);
  const { mutate } = api.saved.setTags.useMutation({
    onSuccess: () => {
      void utils.saved.invalidate();
      void utils.notes.invalidate(undefined, { refetchType: "none" });
    },
    onError: () => {
      setTags(saved);
      toast.failed("save the tags");
    },
  });
  const change = (next: string[]) => {
    setTags(next);
    mutate({ objectId, tags: next });
  };
  const add = (field: HTMLInputElement) => {
    const tag = field.value.trim();
    // Leaving the field comes right after, and would add it once more.
    field.value = "";
    if (tag && !tags.includes(tag)) change([...tags, tag]);
    setIsAdding(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <span
          key={tag}
          className="bg-soft inline-flex h-8 items-center gap-1 rounded-full pr-1.5 pl-3 text-[0.84375rem] font-medium"
        >
          {tag}
          <button
            type="button"
            aria-label={`Remove ${tag}`}
            onClick={() => change(tags.filter((one) => one !== tag))}
            className="text-muted-foreground hover:text-foreground grid size-5 cursor-pointer place-items-center rounded-full"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </span>
      ))}
      {isAdding ? (
        <>
          <Input
            autoFocus
            aria-label="New tag"
            placeholder="Tag, then Enter"
            maxLength={40}
            list={id}
            className="h-8 w-40 rounded-full"
            onBlur={(event) => add(event.currentTarget)}
            onKeyDown={(event) => {
              if (event.key === "Escape") event.currentTarget.value = "";
              if (event.key === "Escape" || event.key === "Enter")
                add(event.currentTarget);
            }}
          />
          <datalist id={id}>
            {knownTags
              .filter((tag) => !tags.includes(tag))
              .map((tag) => (
                <option key={tag} value={tag} />
              ))}
          </datalist>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="text-muted-foreground hover:text-foreground inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2 text-[0.84375rem] font-medium"
        >
          <Plus className="size-3.5" aria-hidden />
          Tag
        </button>
      )}
    </div>
  );
}
