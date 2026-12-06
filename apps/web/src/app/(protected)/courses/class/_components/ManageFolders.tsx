"use client";

import { FolderTree, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";

import { Button, buttonVariants } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { api, type RouterOutputs } from "@/trpc/react";

type Folder = RouterOutputs["courses"]["foldersByCourseId"][number];

const ManageFolders = ({ courseId }: { courseId: string }) => {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [editedName, setEditedName] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  const getFolders = api.courses.foldersByCourseId.useQuery({ id: courseId });
  const updateFolder = api.folders.updateFolder.useMutation();
  const deleteFolder = api.folders.deleteFolder.useMutation();

  useEffect(() => {
    if (isOpen && getFolders.data) {
      setFolders(getFolders.data);
    }
  }, [isOpen, getFolders.data]);

  useEffect(() => {
    const modal = searchParams.get("modal");
    if (modal === "manageFolders") {
      setIsOpen(true);
      const newSearchParams = new URLSearchParams(searchParams);
      newSearchParams.delete("modal");
      const cleanUrl = newSearchParams.toString()
        ? `${window.location.pathname}?${newSearchParams.toString()}`
        : window.location.pathname;
      router.replace(cleanUrl, { scroll: false });
    }
  }, [searchParams, router]);

  const handleEditFolder = async (folderId: string) => {
    if (!editedName.trim()) {
      toast.error("Folder name cannot be empty");
      return;
    }

    try {
      await updateFolder.mutateAsync({
        id: folderId,
        title: editedName.trim(),
      });
      toast.success("Folder updated successfully");
      setEditingFolder(null);
      await getFolders.refetch();
    } catch (error) {
      toast.error("Failed to update folder");
    }
  };

  const handleDeleteFolder = async () => {
    if (!folderToDelete) return;

    try {
      await deleteFolder.mutateAsync({
        id: folderToDelete.id,
      });
      toast.success("Folder deleted successfully");
      setDeleteDialogOpen(false);
      setFolderToDelete(null);
      await getFolders.refetch();
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete folder",
      );
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="size-8"
          aria-label="Manage folders"
        >
          <FolderTree />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage folders</DialogTitle>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          {folders.length === 0 ? (
            <EmptyState
              icon={<FolderTree />}
              title="No folders yet"
              description="Folders are created when you add a class to a new folder."
              className="py-8"
            />
          ) : (
            <div className="divide-y">
              {folders.map((folder) => (
                <div
                  key={folder.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  {editingFolder === folder.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <Input
                        value={editedName}
                        onChange={(e) => setEditedName(e.target.value)}
                        placeholder="Enter folder name"
                        className="flex-1"
                      />
                      <Button
                        size="sm"
                        onClick={() => handleEditFolder(folder.id)}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingFolder(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {folder.title}
                        </p>
                        <p className="text-muted-foreground text-xs tabular-nums">
                          {folder._count?.Class ?? 0} classes
                        </p>
                      </div>
                      <div className="flex">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label={`Rename ${folder.title}`}
                          onClick={() => {
                            setEditingFolder(folder.id);
                            setEditedName(folder.title);
                          }}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${folder.title}`}
                          onClick={() => {
                            setFolderToDelete(folder);
                            setDeleteDialogOpen(true);
                          }}
                          className="text-destructive hover:bg-destructive/12 hover:text-destructive size-8"
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete folder</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{folderToDelete?.title}
              &quot;?
              {folderToDelete &&
                folderToDelete._count &&
                folderToDelete._count.Class > 0 && (
                  <span className="text-destructive mt-2 block font-medium">
                    This folder contains {folderToDelete._count.Class}{" "}
                    class(es). Please move or delete them first.
                  </span>
                )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteFolder}
              disabled={
                folderToDelete?._count?.Class
                  ? folderToDelete._count.Class > 0
                  : false
              }
              className={buttonVariants({ variant: "destructive" })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
};

export default ManageFolders;
