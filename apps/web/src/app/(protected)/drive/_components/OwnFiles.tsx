"use client";

import { useRef, useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import type { FileType } from "@tutly/db/browser";
import {
  Download,
  File as FileIcon,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Upload,
  X,
} from "lucide-react";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { MAX_FILE_SIZE, useFileUpload } from "@/components/useFileUpload";
import { fileKind, type FileKind } from "@/lib/file-kind";
import { openExternalUrl } from "@/lib/native-files";
import { onDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Pagination } from "@tutly/ui/pagination";
import { Progress } from "@tutly/ui/progress";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";
import { TabRow } from "@tutly/ui/tab-row";
import { toast } from "@tutly/ui/toast";
import { cn } from "@tutly/utils";

type DriveFile = RouterOutputs["drive"]["listFiles"]["items"][number];
type Tab = "ALL" | FileType;

const PAGE_ROWS = 25;
const TABS: Record<FileType, string> = {
  OTHER: "Uploaded here",
  NOTES: "In notes",
  ATTACHMENT: "Attachments",
  AVATAR: "Profile pictures",
};
const PLACES: Record<FileType, string> = {
  OTHER: "Uploaded here",
  NOTES: "In a note",
  ATTACHMENT: "Attachment",
  AVATAR: "Profile picture",
};
const ICONS: Record<FileKind, typeof FileIcon> = {
  image: ImageIcon,
  code: FileCode2,
  text: FileText,
  other: FileIcon,
};

/** Everything the reader uploaded, from every place in Tutly. */
export function OwnFiles() {
  const [tab, setTab] = useState<Tab>("ALL");
  const [page, setPage] = useState(1);
  const { data, isError, isPlaceholderData, refetch } =
    api.drive.listFiles.useQuery(
      { fileType: tab === "ALL" ? undefined : tab, page, limit: PAGE_ROWS },
      { placeholderData: keepPreviousData },
    );
  const upload = useOwnUpload();
  const input = useRef<HTMLInputElement>(null);

  const button = (
    <>
      <Button
        disabled={upload.isUploading}
        onClick={() => input.current?.click()}
      >
        <Upload />
        Upload a file
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          // The same file twice has to work.
          event.currentTarget.value = "";
          if (file) void upload.start(file);
        }}
      />
    </>
  );

  if (!data) {
    return (
      <Page>
        {isError ? (
          <LoadError onRetry={() => void refetch()} />
        ) : (
          <FilesSkeleton />
        )}
      </Page>
    );
  }
  const all = data.counts.reduce((sum, { count }) => sum + count, 0);
  if (all === 0 && !upload.name) {
    return (
      <Page>
        <EmptyPage thing="memo" title="No files yet" action={button}>
          Files that you upload here, in your notes or in a chat stand on this
          page. Up to 10 MB each.
        </EmptyPage>
      </Page>
    );
  }
  return (
    <Page>
      <div className="mb-2 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {data.counts.length > 1 ? (
          <TabRow<Tab>
            label="Where the files are from"
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
            tabs={[
              { name: "ALL", label: "All" },
              ...data.counts.map(({ fileType, count }) => ({
                name: fileType,
                label: TABS[fileType],
                count,
              })),
            ]}
          />
        ) : (
          <p className="text-muted-foreground">
            {all} {all === 1 ? "file" : "files"}
          </p>
        )}
        {button}
      </div>
      <Rows className={cn(isPlaceholderData && "opacity-60")}>
        {upload.name && (
          <li className="flex items-center gap-3.5 py-3.25">
            <RowMark>
              <Upload aria-hidden />
            </RowMark>
            <div role="status" className="min-w-0 flex-1">
              <p className="text-item truncate">{upload.name}</p>
              <Progress
                value={upload.percent}
                max={100}
                label="Uploaded"
                className="mt-2 max-w-80"
              />
            </div>
          </li>
        )}
        {data.items.map((file) => (
          <FileRow key={file.id} file={file} showsPlace={tab === "ALL"} />
        ))}
      </Rows>
      {data.totalPages > 1 && (
        <Pagination
          className="mt-5"
          page={data.page}
          pageSize={PAGE_ROWS}
          total={data.total}
          onPageChange={setPage}
        />
      )}
    </Page>
  );
}

function useOwnUpload() {
  const utils = api.useUtils();
  const [name, setName] = useState<string | null>(null);
  const { uploadFile, uploadPercent, isUploading } = useFileUpload({
    fileType: "OTHER",
    isPublic: false,
  });
  return {
    name,
    percent: uploadPercent ?? 0,
    isUploading,
    start: async (file: File) => {
      if (file.size > MAX_FILE_SIZE && fileKind(file.name) !== "image") {
        toast.check("This file is larger than 10 MB");
        return;
      }
      setName(file.name);
      await uploadFile(file);
      await utils.drive.listFiles.invalidate();
      setName(null);
    },
  };
}

const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto max-w-[73.5rem]">
    <PhoneTitle>Files</PhoneTitle>
    {children}
  </div>
);

const ICON_BUTTON =
  "text-muted-foreground hover:bg-soft hover:text-foreground relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150";

function FileRow({
  file: { id, name, fileType, createdAt },
  showsPlace,
}: {
  file: DriveFile;
  showsPlace: boolean;
}) {
  const utils = api.useUtils();
  const refresh = () => utils.drive.listFiles.invalidate();
  const open = api.fileupload.getDownloadUrl.useMutation({
    onSuccess: (answer) => {
      const url = typeof answer === "string" ? answer : answer?.signedUrl;
      if (url) void openExternalUrl(url);
      else toast.failed("open the file");
    },
    onError: (error) => toast.failed("open the file", error),
  });
  const restore = api.drive.restoreFile.useMutation({
    onSuccess: refresh,
    onError: () => toast.failed("bring the file back"),
  });
  const remove = api.fileupload.archiveFile.useMutation({
    onSuccess: async () => {
      toast.deleted("file", { undo: () => restore.mutate({ fileId: id }) });
      await refresh();
    },
    onError: () => toast.failed("delete the file"),
  });
  const Icon = ICONS[fileKind(name)];
  return (
    <Row
      className="relative"
      lead={
        <RowMark>
          <Icon aria-hidden />
        </RowMark>
      }
      title={
        <button
          type="button"
          disabled={open.isPending}
          onClick={() => open.mutate({ fileId: id })}
          className="max-w-full cursor-pointer truncate underline-offset-4 after:absolute after:inset-0 hover:underline"
        >
          {name}
        </button>
      }
      facts={[
        ...(showsPlace ? [PLACES[fileType]] : []),
        `Added ${onDay(createdAt)}`,
      ]}
    >
      <Download
        aria-hidden
        className="text-muted-foreground size-4.75 shrink-0 max-md:hidden"
      />
      <button
        type="button"
        aria-label={`Delete ${name}`}
        disabled={remove.isPending}
        onClick={() => remove.mutate({ fileId: id, reason: "" })}
        className={cn(ICON_BUTTON, "-mr-2.5")}
      >
        <X className="size-4.5" aria-hidden />
      </button>
    </Row>
  );
}

export const FilesSkeleton = () => (
  <div aria-busy className="flex flex-col gap-6 pt-2">
    {[0, 1, 2, 3, 4].map((row) => (
      <div key={row} className="flex items-center gap-3.5">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1">
          <Skeleton className="h-4 w-2/5 rounded-full" />
          <Skeleton className="mt-2 h-3.5 w-1/4 rounded-full" />
        </div>
      </div>
    ))}
  </div>
);
