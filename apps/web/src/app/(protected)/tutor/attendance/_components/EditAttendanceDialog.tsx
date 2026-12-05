"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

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
import { api } from "@/trpc/react";

export interface EditableAttendanceRecord {
  id: string;
  username: string;
  attended: boolean;
  attendedDuration: number | null;
  data?: Array<{ JoinTime?: string } | null> | null;
  user?: { name?: string | null } | null;
}

interface EditAttendanceDialogProps {
  record: EditableAttendanceRecord | null;
  users: Array<{ username: string; name?: string | null }>;
  onClose: () => void;
}

export default function EditAttendanceDialog({
  record,
  users,
  onClose,
}: EditAttendanceDialogProps) {
  const utils = api.useUtils();
  const [username, setUsername] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setUsername(record?.username ?? "");
    setConfirmDelete(false);
  }, [record]);

  const refresh = async () => {
    await Promise.all([
      utils.attendances.viewAttendanceByClassId.invalidate(),
      utils.attendances.getAttendanceOfAllStudents.invalidate(),
    ]);
  };

  const update = api.attendances.updateAttendanceRecord.useMutation({
    onSuccess: async () => {
      toast.success("Attendance record updated");
      await refresh();
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });

  const remove = api.attendances.deleteAttendanceRecord.useMutation({
    onSuccess: async () => {
      toast.success("Attendance record deleted");
      await refresh();
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });

  const trimmed = username.trim();
  const busy = update.isPending || remove.isPending;
  const unchanged = !record || trimmed === record.username;
  const firstJoin = record?.data?.[0]?.JoinTime;

  const readOnlyFields = [
    { label: "Name", value: record?.user?.name ?? "-" },
    { label: "Status", value: record?.attended ? "Present" : "Absent" },
    { label: "Duration (minutes)", value: record?.attendedDuration ?? "-" },
    { label: "Date", value: firstJoin ? firstJoin.split("T")[0] : "-" },
    { label: "Joins", value: record?.data?.length ?? 0 },
  ];

  return (
    <Dialog open={!!record} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[95vw] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit attendance record</DialogTitle>
          <DialogDescription>
            Changes apply only to this session&apos;s attendance record.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!record || unchanged || !trimmed) return;
            update.mutate({ id: record.id, username: trimmed });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="attendance-username">Username</Label>
            <Input
              id="attendance-username"
              list="attendance-username-options"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={busy}
              autoComplete="off"
            />
            <datalist id="attendance-username-options">
              {users.map((u) => (
                <option key={u.username} value={u.username}>
                  {u.name ?? ""}
                </option>
              ))}
            </datalist>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            {readOnlyFields.map((field) => (
              <div key={field.label} className="space-y-0.5">
                <dt className="text-muted-foreground text-xs">{field.label}</dt>
                <dd className="font-medium">{field.value}</dd>
              </div>
            ))}
          </dl>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant={confirmDelete ? "destructive" : "ghost"}
              disabled={busy}
              onClick={() => {
                if (!record) return;
                if (!confirmDelete) {
                  setConfirmDelete(true);
                  return;
                }
                remove.mutate({ id: record.id });
              }}
            >
              {confirmDelete ? "Confirm delete" : "Delete record"}
            </Button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy || unchanged || !trimmed}>
                Save
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
