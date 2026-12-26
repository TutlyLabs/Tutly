"use client";

import { useId, useRef, useState } from "react";

import { useRefresh } from "@/hooks/use-refresh";
import { useFileUpload } from "@/components/useFileUpload";
import { useClientSession } from "@/lib/auth/client";
import { api } from "@/trpc/react";
import { FileType } from "@tutly/db/browser";
import { Button } from "@tutly/ui/button";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import type { Page } from "../types";
import { textOf } from "../types";
import { EditDialog } from "./EditDialog";
import { Field } from "./Field";
import { useSaved } from "./use-saved";

function Photo({ page }: { page: Page }) {
  const input = useRef<HTMLInputElement>(null);
  const saved = useSaved();
  const refresh = useRefresh();
  const update = api.users.updateUserAvatar.useMutation({
    onSuccess: async () => {
      await saved("Picture saved");
      // The small picture in the menu belongs to the session.
      refresh();
    },
    onError: (error) => toast.failed("save the picture", error),
  });
  const { uploadFile, isUploading } = useFileUpload({
    fileType: FileType.AVATAR,
    allowedExtensions: ["jpg", "jpeg", "png", "webp"],
    onUpload: async (file) => {
      if (file.publicUrl) await update.mutateAsync({ avatar: file.publicUrl });
    },
  });
  const isBusy = isUploading || update.isPending;
  return (
    <div className="flex items-center gap-4">
      <PersonAvatar accountId={page.id} src={page.image} size={72} />
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file)
            uploadFile(file).catch((error: unknown) =>
              toast.failed("upload the picture", error),
            );
        }}
      />
      <Button
        type="button"
        variant="secondary"
        disabled={isBusy}
        onClick={() => input.current?.click()}
      >
        {isBusy ? "Uploading" : page.image ? "Change picture" : "Add a picture"}
      </Button>
    </div>
  );
}

export function IntroDialog({
  page,
  onClose,
}: {
  page: Page;
  onClose: () => void;
}) {
  const saved = useSaved();
  const study = page.profile?.academicDetails;
  const [headline, setHeadline] = useState(page.profile?.headline ?? "");
  const [branch, setBranch] = useState(textOf(study, "branch"));
  const [academicYear, setYear] = useState(textOf(study, "academicYear"));
  const [place, setPlace] = useState(page.place ?? "");
  const [openTo, setOpenTo] = useState(page.openTo ?? "");
  const switchId = useId();
  const { data: session } = useClientSession();
  const hasEmail = Boolean(session?.user?.email);
  const metadata = page.profile?.metadata as {
    takesMessages?: unknown;
  } | null;
  const [takesMessages, setTakesMessages] = useState(
    metadata?.takesMessages === true,
  );
  const save = api.profile.setIntro.useMutation({
    onSuccess: async () => {
      await saved();
      onClose();
    },
    onError: (error) => toast.failed("save this", error),
  });
  return (
    <EditDialog
      title="The top of your page"
      onClose={onClose}
      isSaving={save.isPending}
      onSave={() =>
        save.mutate({
          headline,
          branch,
          academicYear,
          place,
          openTo,
          takesMessages,
        })
      }
    >
      <Photo page={page} />
      <Field
        label="One line"
        value={headline}
        onChange={setHeadline}
        maxLength={120}
        placeholder="I build small web apps that still work on a slow connection."
      />
      <div className="grid gap-4.5 sm:grid-cols-2">
        <Field
          label="What you study"
          value={branch}
          onChange={setBranch}
          maxLength={80}
          placeholder="B.Tech Computer Science"
        />
        <Field
          label="Year"
          value={academicYear}
          onChange={setYear}
          maxLength={40}
          placeholder="2028"
        />
        <Field
          label="Place"
          value={place}
          onChange={setPlace}
          maxLength={60}
          placeholder="Hyderabad"
        />
        <Field
          label="Open to"
          value={openTo}
          onChange={setOpenTo}
          maxLength={60}
          placeholder="Open to internships"
        />
      </div>
      <div className="flex items-start gap-3">
        <Switch
          id={switchId}
          className="mt-0.75"
          checked={takesMessages && hasEmail}
          disabled={!hasEmail}
          onCheckedChange={setTakesMessages}
        />
        <label htmlFor={switchId} className="flex-1 cursor-pointer">
          Visitors can write to me
          <span className="text-muted-foreground text-small block text-pretty">
            {hasEmail
              ? "Tutly sends it to your email. They do not see your address."
              : "Your account has no email address yet."}
            {hasEmail &&
              !page.isOpen &&
              " Starts when anyone can open your page."}
          </span>
        </label>
      </div>
    </EditDialog>
  );
}
