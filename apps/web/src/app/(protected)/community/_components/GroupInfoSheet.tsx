"use client";

import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@tutly/ui/sheet";
import { Input } from "@tutly/ui/input";
import { Button } from "@tutly/ui/button";
import { Badge } from "@tutly/ui/badge";
import { api } from "@/trpc/react";
import {
  Crown,
  UserPlus,
  Search,
  X,
  Check,
  LogOut,
  Pencil,
  Save,
} from "lucide-react";
import { Textarea } from "@tutly/ui/textarea";
import { cn } from "@tutly/utils";
import { toast } from "sonner";
import { GroupAvatar } from "./GroupSidebar";
import { UserAvatar } from "@/components/UserAvatar";
import { UserLink } from "@/components/UserLink";

const ROLE_BADGE: Record<string, "warning" | "info" | "muted" | "secondary"> = {
  INSTRUCTOR: "warning",
  MENTOR: "info",
  STUDENT: "muted",
  ADMIN: "secondary",
};

export function GroupInfoSheet({
  groupId,
  open,
  onClose,
  currentUserId,
}: {
  groupId: string;
  open: boolean;
  onClose: () => void;
  currentUserId: string;
}) {
  const utils = api.useUtils();
  const { data: group, refetch } = api.chat.getGroupInfo.useQuery(
    { groupId },
    { enabled: open },
  );

  const [showAddMembers, setShowAddMembers] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isEditingGroup, setIsEditingGroup] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const { data: searchResults = [] } = api.chat.searchUsers.useQuery(
    { query: searchQuery, excludeGroupId: groupId },
    { enabled: searchQuery.length >= 2 },
  );

  const addMembers = api.chat.addMembers.useMutation({
    onSuccess: ({ added }) => {
      toast.success(`Added ${added} member${added !== 1 ? "s" : ""}`);
      setShowAddMembers(false);
      setSearchQuery("");
      setSelectedIds([]);
      void refetch();
      void utils.chat.getMyGroups.invalidate();
    },
    onError: () => toast.error("Failed to add members"),
  });

  const updateGroup = api.chat.updateGroup.useMutation({
    onSuccess: () => {
      toast.success("Group updated");
      setIsEditingGroup(false);
      void refetch();
      void utils.chat.getMyGroups.invalidate();
    },
    onError: () => toast.error("Failed to update group"),
  });

  const leaveGroup = api.chat.leaveGroup.useMutation({
    onSuccess: () => {
      toast.success("Left group");
      onClose();
      void utils.chat.getMyGroups.invalidate();
    },
    onError: (e) => toast.error(e.message ?? "Failed to leave group"),
  });

  const removeMember = api.chat.removeMember.useMutation({
    onSuccess: () => {
      toast.success("Member removed");
      void refetch();
      void utils.chat.getMyGroups.invalidate();
    },
    onError: () => toast.error("Failed to remove member"),
  });

  if (!group) return null;

  const isDM = group.type === "DIRECT";
  const dmOther = isDM
    ? group.members.find((m: any) => m.userId !== currentUserId)
    : null;

  const isAdmin = group.members.some(
    (m: any) => m.userId === currentUserId && m.role === "ADMIN",
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto sm:max-w-sm"
      >
        <SheetHeader className="border-b text-left">
          <SheetTitle className="text-base">
            {isDM ? "Direct message" : "Group info"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {isDM && dmOther ? (
            <UserLink
              username={dmOther.user.username}
              className="hover:bg-muted/60 flex flex-col items-center gap-3 rounded-xl py-6 no-underline transition-colors"
            >
              <GroupAvatar
                name={dmOther.user.name}
                image={dmOther.user.image}
                size={80}
              />
              <div className="text-center">
                <h3 className="text-foreground text-base font-semibold">
                  {dmOther.user.name}
                </h3>
                <p className="text-muted-foreground text-sm">
                  @{dmOther.user.username}
                </p>
                <span className="text-primary mt-2 inline-block text-sm font-medium">
                  View profile
                </span>
              </div>
            </UserLink>
          ) : (
            <div className="flex flex-col items-center gap-3 py-2">
              <GroupAvatar name={group.name} image={group.image} size={72} />
              {isEditingGroup ? (
                <div className="w-full space-y-2">
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Group name"
                    aria-label="Group name"
                    maxLength={100}
                  />
                  <Textarea
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Description (optional)"
                    aria-label="Description"
                    className="resize-none"
                    rows={2}
                    maxLength={300}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      disabled={!editName.trim() || updateGroup.isPending}
                      onClick={() =>
                        updateGroup.mutate({
                          groupId,
                          name: editName.trim(),
                          description: editDesc.trim(),
                        })
                      }
                    >
                      <Save />
                      {updateGroup.isPending ? "Saving…" : "Save"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setIsEditingGroup(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1">
                    <h3 className="text-foreground text-base font-semibold">
                      {group.name}
                    </h3>
                    {isAdmin && group.type === "CUSTOM" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground size-8"
                        aria-label="Edit group"
                        title="Edit group"
                        onClick={() => {
                          setEditName(group.name);
                          setEditDesc(group.description ?? "");
                          setIsEditingGroup(true);
                        }}
                      >
                        <Pencil />
                      </Button>
                    )}
                  </div>
                  {group.description && (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {group.description}
                    </p>
                  )}
                  <p className="text-muted-foreground mt-1 text-xs tabular-nums">
                    {group.members.length} members
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Posting policy (admin-only) */}
          {!isDM && isAdmin && (
            <div>
              <p className="text-muted-foreground mb-2 text-xs font-medium">
                Who can post
              </p>
              <PostingPolicyToggle
                groupId={groupId}
                current={(group as any).postingPolicy ?? "EVERYONE"}
                onChange={() => void refetch()}
              />
            </div>
          )}

          {/* Members list (for non-DM groups) */}
          {!isDM && (
            <div className="space-y-1">
              <div className="mb-2 flex min-h-8 items-center justify-between">
                <p className="text-muted-foreground text-xs font-medium">
                  Members
                </p>
                {isAdmin && !showAddMembers && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAddMembers(true)}
                  >
                    <UserPlus />
                    Add
                  </Button>
                )}
              </div>

              {/* Add members panel */}
              {showAddMembers && (
                <div className="bg-muted/50 mb-3 space-y-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-foreground text-sm font-medium">
                      Add members
                    </p>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label="Close add members"
                      onClick={() => {
                        setShowAddMembers(false);
                        setSearchQuery("");
                        setSelectedIds([]);
                      }}
                    >
                      <X />
                    </Button>
                  </div>
                  <div className="relative">
                    <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                    <Input
                      autoFocus
                      placeholder="Search by name or username…"
                      aria-label="Search people to add"
                      className="bg-background pl-9"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  {searchResults.length > 0 && (
                    <div className="max-h-48 space-y-1 overflow-y-auto">
                      {searchResults.map((u: any) => {
                        const selected = selectedIds.includes(u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => toggleSelect(u.id)}
                            aria-pressed={selected}
                            className={cn(
                              "focus-visible:ring-ring flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none",
                              selected ? "bg-accent" : "hover:bg-muted",
                            )}
                          >
                            <UserAvatar src={u.image} name={u.name} size={28} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">
                                {u.name}
                              </p>
                              <p className="text-muted-foreground truncate text-xs">
                                @{u.username}
                              </p>
                            </div>
                            {selected && (
                              <Check className="text-primary size-4 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {searchQuery.length >= 2 && searchResults.length === 0 && (
                    <p className="text-muted-foreground py-2 text-center text-xs">
                      No people found.
                    </p>
                  )}

                  {selectedIds.length > 0 && (
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={addMembers.isPending}
                      onClick={() =>
                        addMembers.mutate({ groupId, userIds: selectedIds })
                      }
                    >
                      {addMembers.isPending
                        ? "Adding…"
                        : `Add ${selectedIds.length} member${selectedIds.length !== 1 ? "s" : ""}`}
                    </Button>
                  )}
                </div>
              )}

              {group.members.map((m: any) => (
                <MemberRow
                  key={m.userId}
                  member={m}
                  isCurrentUser={m.userId === currentUserId}
                  canRemove={
                    isAdmin &&
                    group.type === "CUSTOM" &&
                    m.userId !== currentUserId
                  }
                  onRemove={() => {
                    if (confirm(`Remove ${m.user.name} from the group?`)) {
                      removeMember.mutate({ groupId, targetUserId: m.userId });
                    }
                  }}
                />
              ))}

              {/* Leave group button — only for CUSTOM groups */}
              {group.type === "CUSTOM" && (
                <div className="mt-4 border-t pt-3">
                  <Button
                    variant="outline"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10 w-full"
                    disabled={leaveGroup.isPending}
                    onClick={() => {
                      if (confirm("Leave this group?"))
                        leaveGroup.mutate({ groupId });
                    }}
                  >
                    <LogOut />
                    {leaveGroup.isPending ? "Leaving…" : "Leave group"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function MemberRow({
  member,
  isCurrentUser,
  canRemove,
  onRemove,
}: {
  member: any;
  isCurrentUser: boolean;
  canRemove?: boolean;
  onRemove?: () => void;
}) {
  const user = member.user;
  const roleLabel = user.role.charAt(0) + user.role.slice(1).toLowerCase();

  return (
    <div className="hover:bg-muted/60 -mx-2 flex items-center gap-2 rounded-lg p-2 transition-colors">
      <UserLink
        username={user.username}
        className="flex min-w-0 flex-1 items-center gap-3 no-underline"
      >
        <UserAvatar src={user.image} name={user.name} size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-foreground truncate text-sm font-medium">
            {user.name}
            {isCurrentUser && (
              <span className="text-muted-foreground font-normal"> (You)</span>
            )}
          </p>
          <p className="text-muted-foreground truncate text-xs">
            @{user.username}
          </p>
        </div>
      </UserLink>
      <Badge variant={ROLE_BADGE[user.role] ?? "muted"}>{roleLabel}</Badge>
      {member.role === "ADMIN" && (
        <Crown
          className="text-warning size-4 shrink-0"
          aria-label="Group admin"
        />
      )}
      {canRemove && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onRemove}
          className="text-muted-foreground hover:text-destructive size-8 shrink-0"
          title="Remove from group"
          aria-label={`Remove ${user.name} from group`}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

function PostingPolicyToggle({
  groupId,
  current,
  onChange,
}: {
  groupId: string;
  current: "EVERYONE" | "ADMINS_ONLY";
  onChange: () => void;
}) {
  const [policy, setPolicy] = useState(current);
  const updatePolicy = api.chat.updatePostingPolicy.useMutation({
    onSuccess: () => {
      toast.success("Posting policy updated");
      onChange();
    },
    onError: () => {
      toast.error("Failed to update");
      setPolicy(current);
    },
  });

  const apply = (next: "EVERYONE" | "ADMINS_ONLY") => {
    setPolicy(next);
    updatePolicy.mutate({ groupId, postingPolicy: next });
  };

  const options: Array<{
    value: "EVERYONE" | "ADMINS_ONLY";
    label: string;
    hint: string;
  }> = [
    {
      value: "EVERYONE",
      label: "All members",
      hint: "Anyone in the group can post",
    },
    {
      value: "ADMINS_ONLY",
      label: "Admins only",
      hint: "Instructors and mentors only",
    },
  ];

  return (
    <div className="space-y-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={updatePolicy.isPending}
          onClick={() => apply(o.value)}
          aria-pressed={policy === o.value}
          className={cn(
            "focus-visible:ring-ring flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60",
            policy === o.value
              ? "border-primary bg-primary/5"
              : "hover:bg-muted/60",
          )}
        >
          <div>
            <p className="text-foreground text-sm font-medium">{o.label}</p>
            <p className="text-muted-foreground text-xs">{o.hint}</p>
          </div>
          {policy === o.value && (
            <Check className="text-primary size-4 shrink-0" />
          )}
        </button>
      ))}
    </div>
  );
}
