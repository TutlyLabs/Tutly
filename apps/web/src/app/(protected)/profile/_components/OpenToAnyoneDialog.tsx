"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { toast } from "@tutly/ui/toast";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Skeleton } from "@tutly/ui/skeleton";

import { api } from "@/trpc/react";

import { HandleField } from "./HandleField";

const loading = <Skeleton className="h-72 w-full" />;
const ProfileView = dynamic(
  () =>
    import("@/components/profile/ProfileView").then(
      (module) => module.ProfileView,
    ),
  { ssr: false, loading: () => loading },
);

interface OpenToAnyoneProps {
  prefix: string;
  handle: string | null;
  onClose: () => void;
}

/** Asks once before people without an account can see the page. */
export function OpenToAnyoneDialog(props: OpenToAnyoneProps) {
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-4 overflow-y-auto sm:max-w-2xl">
        <Confirmation {...props} />
      </DialogContent>
    </Dialog>
  );
}

function Confirmation({ prefix, handle, onClose }: OpenToAnyoneProps) {
  const utils = api.useUtils();
  const [isAdult, setIsAdult] = useState(false);
  // Never from memory: the page may have been edited a moment ago.
  const preview = api.profile.preview.useQuery(undefined, {
    staleTime: 0,
    gcTime: 0,
  });
  const page = preview.data;
  const open = api.profile.setAudience.useMutation({
    networkMode: "always",
    onSuccess: ({ audience }) => {
      utils.profile.settings.setData(
        undefined,
        (now) => now && { ...now, audience },
      );
      toast.done("Anyone with your link can see your profile now");
      void utils.profile.invalidate();
      void utils.users.getPublicProfile.invalidate();
      onClose();
    },
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>Open your profile to anyone?</DialogTitle>
        <DialogDescription>
          Everyone who has your link can then see this page, also without a
          Tutly account. They never see your username, email, phone number,
          marks or attendance. You can close it again at any time.
        </DialogDescription>
      </DialogHeader>

      {!handle && <HandleField prefix={prefix} current={null} />}

      <div className="space-y-2">
        <p className="text-foreground text-sm font-medium">
          What they will see
        </p>
        {page ? (
          <div
            tabIndex={0}
            role="region"
            aria-label="Preview of your profile"
            className="focus-visible:ring-ring h-[min(18rem,32dvh)] overflow-y-auto rounded-lg border focus-visible:ring-2 focus-visible:outline-none"
          >
            <div inert>
              <ProfileView profile={page} asVisitor />
            </div>
          </div>
        ) : preview.isLoading ? (
          loading
        ) : (
          <div className="text-muted-foreground flex h-32 flex-col items-center justify-center gap-2 rounded-lg border text-sm">
            The preview could not be loaded.
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void preview.refetch()}
            >
              Try again
            </Button>
          </div>
        )}
      </div>

      <label className="text-foreground flex min-h-10 cursor-pointer items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          checked={isAdult}
          onChange={(event) => setIsAdult(event.target.checked)}
          className="accent-primary size-4 cursor-pointer"
        />
        I am 18 or older
      </label>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          disabled={!handle || !isAdult || !page || open.isPending}
          onClick={() => open.mutate({ audience: "ANYONE", isAdult: true })}
        >
          {open.isPending ? "Opening…" : "Open to anyone"}
        </Button>
      </DialogFooter>
    </>
  );
}
