"use client";

import { useId, useState } from "react";
import { toast } from "@tutly/ui/toast";

import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { cn } from "@tutly/utils";

import { api } from "@/trpc/react";

/** The last part of the profile link: ideas, a check while typing, and saving. */
export function HandleField({
  prefix,
  current,
  onSaved,
  onCancel,
}: {
  prefix: string;
  current: string | null;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const utils = api.useUtils();
  const [text, setText] = useState(current ?? "");
  const wanted = text.trim().toLowerCase();
  const settled = useDebounce(wanted, 400);

  const suggestions = api.profile.suggestHandles.useQuery(undefined, {
    enabled: !current,
  });
  const ideas = current ? [] : (suggestions.data ?? []);
  const check = api.profile.checkHandle.useQuery(
    { handle: settled },
    { enabled: !!settled && settled !== current, staleTime: 0 },
  );
  const save = api.profile.setHandle.useMutation({
    onSuccess: ({ handle }) => {
      setText(handle);
      toast.done(current ? "Your link is changed" : "Your link is ready");
      void utils.profile.invalidate();
      void utils.users.getPublicProfile.invalidate();
      void utils.users.getUserProfile.invalidate();
      onSaved?.();
    },
    onError: () => undefined,
  });

  const answer = check.data?.handle === wanted ? check.data : undefined;
  const isUnchanged = wanted === (current ?? "");
  const refusal =
    save.error &&
    ((save.error.data?.httpStatus ?? 500) < 500
      ? save.error.message
      : "Could not save this link. Try again");
  const problem = refusal ?? answer?.message;
  const isFree = !isUnchanged && !!answer && !answer.problem && !save.error;
  const status = isUnchanged
    ? ""
    : (problem ??
      (isFree
        ? "This link is free"
        : check.error
          ? "Could not check this link. Try again"
          : "Checking…"));

  const write = (value: string) => {
    save.reset();
    setText(value);
  };

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (isFree) save.mutate({ handle: wanted });
      }}
    >
      <label htmlFor={id} className="text-foreground text-sm font-medium">
        {current ? "Your new link" : "Choose your link"}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="border-input dark:bg-input/30 focus-within:ring-ring/50 focus-within:border-ring flex min-w-0 flex-1 items-center rounded-md border focus-within:ring-[3px]">
          <span className="text-muted-foreground shrink-0 pl-3 text-sm">
            {prefix}
          </span>
          <Input
            id={id}
            value={text}
            onChange={(event) => write(event.target.value)}
            maxLength={30}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={`${id}-status ${id}-rules`}
            aria-invalid={!isUnchanged && !!problem}
            className="min-w-0 flex-1 border-0 pl-0.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={!isFree || save.isPending}>
            {save.isPending ? "Saving…" : "Use this link"}
          </Button>
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </div>
      <p
        id={`${id}-status`}
        role="status"
        className={cn(
          "min-h-4 text-xs",
          problem
            ? "text-destructive"
            : isFree
              ? "text-emerald-700 dark:text-emerald-400"
              : "text-muted-foreground",
        )}
      >
        {status}
      </p>
      {ideas.length > 0 && (
        <div
          role="group"
          aria-label="Ideas from your name"
          className="flex flex-wrap gap-1.5"
        >
          {ideas.map((idea) => (
            <Button
              key={idea}
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-full px-3 text-xs"
              onClick={() => write(idea)}
            >
              {idea}
            </Button>
          ))}
        </div>
      )}
      <p id={`${id}-rules`} className="text-muted-foreground text-xs">
        3 to 30 letters, numbers and hyphens. You can change it 5 times. Earlier
        links keep working and lead to the new one.
      </p>
    </form>
  );
}
