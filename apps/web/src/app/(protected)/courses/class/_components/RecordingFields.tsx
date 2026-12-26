"use client";

import { VideoUpload } from "@/components/VideoUpload";
import type { VideoSource } from "@/lib/class-recording";
import { useCanUpload } from "@/lib/video-upload/use-can-upload";
import { Input } from "@tutly/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";

export function RecordingFields({
  source,
  onSourceChange,
  link,
  onLinkChange,
  uploadedId,
  onUploadedChange,
  onUploadActiveChange,
  hasUpload = false,
  isLive = false,
}: {
  source: VideoSource;
  onSourceChange: (source: VideoSource) => void;
  link: string;
  onLinkChange: (link: string) => void;
  uploadedId: string | null;
  onUploadedChange: (videoId: string | null) => void;
  onUploadActiveChange: (active: boolean) => void;
  hasUpload?: boolean;
  isLive?: boolean;
}) {
  const canUpload = useCanUpload();
  return (
    <>
      <Select
        value={source}
        onValueChange={(value) => onSourceChange(value as VideoSource)}
      >
        <SelectTrigger
          className="w-full"
          aria-label={isLive ? "Recording type" : "Video type"}
        >
          <SelectValue placeholder="Video type" />
        </SelectTrigger>
        <SelectContent>
          {(canUpload || source === "HLS") && (
            <SelectItem value="HLS">Upload video (HLS)</SelectItem>
          )}
          <SelectItem value="DRIVE">Drive</SelectItem>
          <SelectItem value="YOUTUBE">YouTube</SelectItem>
          {/* Tutly cannot play these, so a live class only keeps an old one. */}
          {(!isLive || source === "ZOOM") && (
            <SelectItem value="ZOOM">Zoom Recording</SelectItem>
          )}
        </SelectContent>
      </Select>
      {source === "HLS" ? (
        <>
          {hasUpload && !uploadedId && (
            <p className="text-muted-foreground rounded-md border border-dashed px-3 py-2 text-xs">
              HLS video already uploaded.
              {canUpload && " To replace it, pick a new file:"}
            </p>
          )}
          {(canUpload || uploadedId) && (
            <VideoUpload
              videoId={uploadedId}
              onUploaded={onUploadedChange}
              onCleared={() => onUploadedChange(null)}
              onActiveChange={onUploadActiveChange}
            />
          )}
        </>
      ) : (
        <Input
          type="text"
          aria-label={isLive ? "Recording link" : "Video link"}
          placeholder={isLive ? "Recording link" : "Video link"}
          value={link}
          onChange={(event) => onLinkChange(event.target.value)}
        />
      )}
    </>
  );
}
