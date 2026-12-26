"use client";

import { useId, useRef, useState } from "react";

import { shotFromFile } from "@/lib/shot-from-file";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import type { Work } from "../types";
import { webLink } from "../types";
import { EditDialog } from "./EditDialog";
import { Field } from "./Field";
import { useSaved } from "./use-saved";

function Picture({ work }: { work: Work }) {
  const input = useRef<HTMLInputElement>(null);
  const saved = useSaved();
  const [shown, setShown] = useState(work.picture);
  const [isReading, setReading] = useState(false);
  const change = api.portfolio.setPicture.useMutation({
    onSuccess: () => saved("Picture saved"),
    onError: (error) => {
      setShown(work.picture);
      toast.failed("save the picture", error);
    },
  });
  const take = async (file: File) => {
    setReading(true);
    try {
      const picture = await shotFromFile(file);
      setShown(`data:image/jpeg;base64,${picture}`);
      change.mutate({ id: work.id, picture });
    } catch (error) {
      toast.failed("read this picture", error);
    }
    setReading(false);
  };
  const isBusy = isReading || change.isPending;
  return (
    <div>
      <p className="text-small mb-1.5 font-semibold">Picture</p>
      <div className="flex items-center gap-4">
        {shown && (
          <img
            src={shown}
            alt=""
            className="rounded-item aspect-16/10 w-36 object-cover object-top-left"
          />
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void take(file);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => input.current?.click()}
          >
            {isBusy ? "Saving" : shown ? "Change" : "Add a picture"}
          </Button>
          {shown && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={() => {
                setShown(null);
                change.mutate({ id: work.id, picture: null });
              }}
            >
              Remove
            </Button>
          )}
        </div>
      </div>
      {!shown && work.isPage && (
        <p className="text-muted-foreground text-small mt-1.5">
          Not needed: this work shows itself.
        </p>
      )}
    </div>
  );
}

/** Shown only when there is feedback to show. */
function MentorWords({
  work,
  isOn,
  onChange,
}: {
  work: Work;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}) {
  const id = useId();
  if (!work.owner?.hasFeedback) return null;
  return (
    <div className="flex items-start gap-3">
      <Switch id={id} checked={isOn} onCheckedChange={onChange} />
      <label htmlFor={id} className="-mt-0.5 cursor-pointer">
        <span className="block font-semibold">Show what your mentor wrote</span>
        <span className="text-muted-foreground text-small block">
          {work.owner.mentorAgreed
            ? "Your mentor agreed."
            : "It appears once your mentor agrees as well."}
        </span>
      </label>
    </div>
  );
}

export function WorkForm({
  work,
  onClose,
}: {
  work: Work;
  onClose: () => void;
}) {
  const saved = useSaved();
  const [title, setTitle] = useState(work.title);
  const [sentence, setSentence] = useState(work.sentence);
  const [learned, setLearned] = useState(work.learned);
  const [text, setText] = useState(work.text ?? "");
  const [codeLink, setCodeLink] = useState(work.codeLink ?? "");
  const [showsFeedback, setShowsFeedback] = useState(
    work.owner?.showsFeedback ?? false,
  );
  const edit = api.portfolio.edit.useMutation({
    onSuccess: async () => {
      await saved();
      onClose();
    },
    onError: (error) => toast.failed("save this", error),
  });
  const remove = api.portfolio.remove.useMutation({
    onSuccess: async () => {
      await saved("Taken off your page");
      onClose();
    },
    onError: (error) => toast.failed("take this off your page", error),
  });
  const save = () => {
    const link = webLink(codeLink.trim());
    if (codeLink.trim() && !link) {
      toast.check("The link to the code is not a web address");
      return;
    }
    edit.mutate({
      id: work.id,
      title,
      sentence,
      learned,
      codeLink: link,
      showsFeedback,
      ...(work.kind === "TEXT" && { text }),
    });
  };
  return (
    <EditDialog
      title={work.title}
      onClose={onClose}
      onSave={save}
      isSaving={edit.isPending}
    >
      <Field
        label="Title"
        value={title}
        onChange={setTitle}
        maxLength={80}
        required
      />
      <Field
        label="One sentence"
        value={sentence}
        onChange={setSentence}
        maxLength={160}
        placeholder="What is it, and who is it for?"
      />
      {work.kind === "TEXT" && (
        <Field
          label="Text"
          value={text}
          onChange={setText}
          maxLength={5000}
          rows={8}
          required
        />
      )}
      <Field
        label="What you learned"
        value={learned}
        onChange={setLearned}
        maxLength={600}
        rows={3}
      />
      {work.kind === "RUN" && (
        <Field
          label="Link to the code"
          value={codeLink}
          onChange={setCodeLink}
          placeholder="github.com/you/project"
          inputMode="url"
          hint="Only if you want others to read it."
        />
      )}
      <Picture work={work} />
      <MentorWords
        work={work}
        isOn={showsFeedback}
        onChange={setShowsFeedback}
      />
      <div className="border-line border-t pt-4">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-danger -ml-2.5"
          disabled={remove.isPending}
          onClick={() => remove.mutate({ id: work.id })}
        >
          Take it off my page
        </Button>
      </div>
    </EditDialog>
  );
}
