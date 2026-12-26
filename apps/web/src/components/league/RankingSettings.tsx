"use client";

import { useState } from "react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Switch } from "@tutly/ui/switch";

/** How a student appears in rankings: real name, nickname or not at all. */
export function RankingSettings({ onClose }: { onClose: () => void }) {
  const { data } = api.engagement.settings.useQuery();
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Your name in rankings</DialogTitle>
          <DialogDescription>
            Staff always see who is behind a nickname.
          </DialogDescription>
        </DialogHeader>
        {data && <Form settings={data} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Form({
  settings,
  onClose,
}: {
  settings: { nickname: string | null; hiddenFromRankings: boolean };
  onClose: () => void;
}) {
  const utils = api.useUtils();
  const [nickname, setNickname] = useState(settings.nickname ?? "");
  const [isHidden, setHidden] = useState(settings.hiddenFromRankings);
  const { mutate, isPending } = api.engagement.updateSettings.useMutation({
    onSuccess: () => {
      void utils.engagement.settings.invalidate();
      void utils.league.invalidate();
      onClose();
    },
  });
  const typed = nickname.trim();
  const isTooShort = typed.length === 1;
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        mutate({ nickname: typed || null, hiddenFromRankings: isHidden });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="nickname">Nickname</Label>
        <Input
          id="nickname"
          value={nickname}
          maxLength={30}
          placeholder="Empty: your real name"
          autoComplete="off"
          onChange={(event) => setNickname(event.target.value)}
        />
        {isTooShort && (
          <p className="text-muted-foreground text-small">
            A nickname needs at least two letters.
          </p>
        )}
      </div>
      <div className="flex items-start justify-between gap-6">
        <div>
          <Label htmlFor="hidden">Hide me</Label>
          <p className="text-muted-foreground text-small mt-1">
            Nobody sees you in a ranking. You still earn points, but you get no
            place and cannot move up.
          </p>
        </div>
        <Switch id="hidden" checked={isHidden} onCheckedChange={setHidden} />
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending || isTooShort}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
