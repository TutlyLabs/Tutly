"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, Search, X } from "lucide-react";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Textarea } from "@tutly/ui/textarea";
import { Label } from "@tutly/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@tutly/ui/dialog";
import { api } from "@/trpc/react";
import { cn } from "@tutly/utils";
import { UserAvatar } from "@/components/UserAvatar";

interface CreateGroupDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (id: string) => void;
}

export function CreateGroupDialog({
  open,
  onClose,
  onCreated,
}: CreateGroupDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<
    { id: string; name: string; username: string; image: string | null }[]
  >([]);

  const utils = api.useUtils();

  const { data: searchResults = [] } = api.chat.searchUsers.useQuery(
    { query: searchQ },
    { enabled: searchQ.length >= 2 },
  );

  const createGroup = api.chat.createGroup.useMutation({
    onSuccess: (group) => {
      toast.success("Group created!");
      void utils.chat.getMyGroups.invalidate();
      handleClose();
      onCreated?.(group.id);
    },
    onError: () => toast.error("Failed to create group"),
  });

  const handleClose = () => {
    setName("");
    setDescription("");
    setSearchQ("");
    setSelectedUsers([]);
    onClose();
  };

  const toggleUser = (user: (typeof selectedUsers)[0]) => {
    setSelectedUsers((prev) => {
      const exists = prev.find((u) => u.id === user.id);
      return exists ? prev.filter((u) => u.id !== user.id) : [...prev, user];
    });
  };

  const handleCreate = () => {
    if (!name.trim()) {
      toast.error("Group name is required");
      return;
    }
    if (selectedUsers.length === 0) {
      toast.error("Add at least one member");
      return;
    }
    createGroup.mutate({
      name: name.trim(),
      description: description.trim() || undefined,
      memberUserIds: selectedUsers.map((u) => u.id),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create group</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="create-group-name">Group name</Label>
            <Input
              id="create-group-name"
              placeholder="e.g. Study group"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="create-group-description">
              Description
              <span className="text-muted-foreground font-normal">
                Optional
              </span>
            </Label>
            <Textarea
              id="create-group-description"
              placeholder="What is this group for?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="resize-none"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="create-group-members">Members</Label>
            {selectedUsers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedUsers.map((u) => (
                  <span
                    key={u.id}
                    className="bg-primary/10 text-primary flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2.5 text-xs font-medium"
                  >
                    {u.name.split(" ")[0]}
                    <button
                      type="button"
                      onClick={() => toggleUser(u)}
                      aria-label={`Remove ${u.name}`}
                      className="hover:bg-primary/10 focus-visible:ring-ring grid size-5 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* User search */}
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                id="create-group-members"
                placeholder="Search people to add…"
                className="pl-9"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
            </div>

            {searchResults.length > 0 && (
              <div className="max-h-44 divide-y overflow-y-auto rounded-lg border">
                {searchResults.map((user: any) => {
                  const isSelected = selectedUsers.some(
                    (u) => u.id === user.id,
                  );
                  return (
                    <button
                      key={user.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => toggleUser(user)}
                      className={cn(
                        "focus-visible:ring-ring flex w-full items-center gap-3 px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
                        isSelected ? "bg-accent" : "hover:bg-muted/60",
                      )}
                    >
                      <UserAvatar src={user.image} name={user.name} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="text-foreground truncate text-sm font-medium">
                          {user.name}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          @{user.username}
                        </p>
                      </div>
                      {isSelected && (
                        <Check className="text-primary size-4 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button onClick={handleCreate} disabled={createGroup.isPending}>
            {createGroup.isPending ? "Creating…" : "Create group"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
