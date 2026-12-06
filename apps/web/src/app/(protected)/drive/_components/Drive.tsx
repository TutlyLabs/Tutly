"use client";

import { formatDistanceToNow } from "date-fns";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { PageHeader } from "@tutly/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { useFileUpload } from "@/components/useFileUpload";
import { openExternalUrl } from "@/lib/native-files";
import { api, type RouterOutputs } from "@/trpc/react";
import { useRouter } from "next/navigation";

type DriveFile = RouterOutputs["drive"]["getUserFiles"][number];

const Drive = ({ uploadedFiles }: { uploadedFiles: DriveFile[] }) => {
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const router = useRouter();

  const { uploadFile } = useFileUpload({
    fileType: "OTHER",
    onUpload: async (file) => {
      if (!file?.publicUrl) return;
      toast.success("File uploaded successfully");
    },
  });

  const { mutateAsync: archiveFile } = api.fileupload.archiveFile.useMutation({
    onSuccess: () => {
      toast.success("File deleted successfully");
      setDeleteReason("");
    },
    onError: () => {
      toast.error("Failed to delete file");
    },
  });

  const { mutate: downloadFile } = api.fileupload.getDownloadUrl.useMutation({
    onSuccess: (data) => {
      const url = typeof data === "string" ? data : data?.signedUrl;
      if (url) void openExternalUrl(url);
    },
    onError: () => {
      toast.error("Failed to download file");
    },
  });

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    setIsUploading(true);

    const file = e.target.files[0];
    if (!file) return;
    try {
      await uploadFile(file);
      toast.success("File uploaded successfully");
    } catch (err) {
      toast.error("Upload failed");
      console.error("Upload error:", err);
    }
    router.refresh();
    setIsUploading(false);
  };

  const handleDownload = (fileId: string) => {
    downloadFile({ fileId });
  };

  const handleArchive = async (fileId: string) => {
    try {
      await archiveFile({
        fileId,
        reason: deleteReason,
      });
    } catch {
      // onError already surfaced the failure; don't reject out of the handler.
      return;
    }
    router.refresh();
  };

  const fileTypes = ["ALL", "OTHER", "NOTES", "ATTACHMENT", "AVATAR"] as const;

  const DeleteDialog = ({ fileId }: { fileId: string }) => (
    <Button
      variant="ghost"
      size="icon"
      title="Delete"
      aria-label="Delete file"
      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive size-8"
      onClick={async () => {
        const reason = window.prompt("Please enter a reason for deletion:");
        if (reason !== null) {
          setDeleteReason(reason);
          await handleArchive(fileId);
        }
      }}
    >
      <Trash2 />
    </Button>
  );

  const FileCard = ({ file }: { file: DriveFile }) => (
    <Card key={file.id} className="flex items-center gap-3 p-4">
      <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
        <FileText className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <h3
          className="text-foreground truncate text-sm font-medium"
          title={file.name}
        >
          {file.name}
        </h3>
        <p className="text-muted-foreground text-xs">
          {formatDistanceToNow(new Date(file.createdAt), {
            addSuffix: true,
          })}
        </p>
      </div>
      <div className="flex shrink-0 items-center">
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground size-8"
          onClick={() => void handleDownload(file.id)}
          aria-label="Download"
          title="Download"
        >
          <Download />
        </Button>
        <DeleteDialog fileId={file.id} />
      </div>
    </Card>
  );

  const DriveEmptyState = ({ fileType }: { fileType?: string }) => (
    <Card>
      <EmptyState
        icon={<FileText />}
        title={`No ${fileType ? `${fileType.toLowerCase()} ` : ""}files yet`}
        description={`Your uploaded ${fileType ? `${fileType.toLowerCase()} ` : ""}files will appear here.`}
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
          >
            <Upload />
            Upload a file
          </Button>
        }
      />
    </Card>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Drive"
        description="Upload, browse and manage your files."
        actions={
          <>
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
            >
              <Upload />
              {isUploading ? "Uploading..." : "Upload file"}
            </Button>
            <Input
              ref={fileInputRef}
              type="file"
              onChange={handleUpload}
              className="hidden"
            />
          </>
        }
      />

      {isUploading && (
        <div className="bg-muted h-1.5 overflow-hidden rounded-full">
          <div className="bg-primary h-full w-1/3 animate-pulse rounded-full" />
        </div>
      )}

      <Tabs defaultValue="ALL" className="flex flex-col gap-4">
        <TabsList className="max-w-full self-start">
          {fileTypes.map((type) => (
            <TabsTrigger key={type} value={type}>
              {type.charAt(0) + type.slice(1).toLowerCase()}
            </TabsTrigger>
          ))}
        </TabsList>

        {fileTypes.map((fileType) => {
          const filteredFiles =
            fileType === "ALL"
              ? uploadedFiles
              : uploadedFiles.filter((file) => file.fileType === fileType);

          return (
            <TabsContent key={fileType} value={fileType} className="m-0">
              {filteredFiles.length === 0 ? (
                <DriveEmptyState
                  fileType={fileType !== "ALL" ? fileType : ""}
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredFiles.map((file) => (
                    <FileCard key={file.id} file={file} />
                  ))}
                </div>
              )}
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
};

export default Drive;
