"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { Plus, Video, Phone, Radio } from "lucide-react";
import { useRouter } from "next/navigation";

import {
  canPlayLink,
  recordingInput,
  storedRecording,
  takesRecording,
  toInstant,
  type VideoSource,
} from "@/lib/class-recording";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { RadioGroup, RadioGroupItem } from "@tutly/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { api, type RouterOutputs } from "@/trpc/react";

import { RecordingFields } from "./RecordingFields";

type Folder = RouterOutputs["courses"]["foldersByCourseId"][number];

interface EditClassDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  classDetails: RouterOutputs["classes"]["getClassDetails"];
}

function parseZoomUrl(url: string): {
  meetingId: string;
  passcode: string;
} {
  const result = { meetingId: "", passcode: "" };
  try {
    const idMatch = url.match(/\/j\/(\d+)/);
    if (idMatch?.[1]) {
      const raw = idMatch[1];
      result.meetingId = raw.replace(/(\d{3})(\d{4})(\d{4})/, "$1 $2 $3");
    }
    const urlObj = new URL(url);
    const pwd = urlObj.searchParams.get("pwd");
    if (pwd) result.passcode = pwd;
  } catch {
    // ignore
  }
  return result;
}

const formatDateTimeLocal = (date: Date | null | undefined): string => {
  if (!date) return "";
  const d = new Date(date);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
};

const EditClassDialog = ({
  isOpen,
  onOpenChange,
  courseId,
  classDetails,
}: EditClassDialogProps) => {
  const [classTitle, setClassTitle] = useState("");
  const [textValue, setTextValue] = useState("Update Class");
  const [folderName, setFolderName] = useState("");
  const [folders, setFolders] = useState<Folder[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string>("");
  const [createdAt, setCreatedAt] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [classType, setClassType] = useState<"RECORDED" | "LIVE">("RECORDED");
  const [videoLink, setVideoLink] = useState("");
  const [videoType, setVideoType] = useState<VideoSource>("DRIVE");
  const [uploadedVideoId, setUploadedVideoId] = useState<string | null>(null);
  const [uploadActive, setUploadActive] = useState(false);
  const [liveProvider, setLiveProvider] = useState<"ZOOM" | "GOOGLE_MEET">(
    "ZOOM",
  );
  const [meetingUrl, setMeetingUrl] = useState("");
  const [meetingId, setMeetingId] = useState("");
  const [meetingPasscode, setMeetingPasscode] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

  const router = useRouter();
  const utils = api.useUtils();
  const updateClass = api.classes.updateClass.useMutation({
    onSuccess: () =>
      utils.classes.getClassDetails.invalidate({ id: classDetails.id }),
  });
  const getFolders = api.courses.foldersByCourseId.useQuery({ id: courseId });

  useEffect(() => {
    if (classDetails) {
      setClassTitle(classDetails.title ?? "");
      const recording = storedRecording(
        classDetails.video,
        classDetails.meetingUrl,
      );
      setVideoLink(recording.link);
      setVideoType(recording.source);
      setUploadedVideoId(null);
      setCreatedAt(
        new Date(classDetails.createdAt).toISOString().split("T")[0],
      );
      setSelectedFolder(classDetails.Folder?.id ?? "");
      setClassType(
        (classDetails.classType as "RECORDED" | "LIVE") || "RECORDED",
      );
      setLiveProvider(
        (classDetails.liveProvider as "ZOOM" | "GOOGLE_MEET") || "ZOOM",
      );
      setMeetingUrl(classDetails.meetingUrl ?? "");
      setMeetingId(classDetails.meetingId ?? "");
      setMeetingPasscode(classDetails.meetingPasscode ?? "");
      setStartTime(formatDateTimeLocal(classDetails.startTime));
      setEndTime(formatDateTimeLocal(classDetails.endTime));
    }
  }, [classDetails]);

  useEffect(() => {
    if (getFolders.data) setFolders(getFolders.data);
  }, [getFolders.data]);

  const isLive = classType === "LIVE";
  const hasUpload = classDetails.video?.videoType === "HLS";
  const recordingFields = (
    <RecordingFields
      isLive={isLive}
      source={videoType}
      onSourceChange={setVideoType}
      link={videoLink}
      onLinkChange={setVideoLink}
      uploadedId={uploadedVideoId}
      onUploadedChange={setUploadedVideoId}
      onUploadActiveChange={setUploadActive}
      hasUpload={hasUpload}
    />
  );

  const handleMeetingUrlChange = useCallback(
    (url: string) => {
      setMeetingUrl(url);
      if (liveProvider === "ZOOM" && url.includes("zoom")) {
        const parsed = parseZoomUrl(url);
        if (parsed.meetingId) setMeetingId(parsed.meetingId);
        if (parsed.passcode) setMeetingPasscode(parsed.passcode);
      }
    },
    [liveProvider],
  );

  const handleUpdateClass = async () => {
    if (!classTitle.trim()) {
      toast.error("Please fill all necessary fields");
      return;
    }
    if (classType === "LIVE") {
      if (!meetingUrl.trim()) {
        toast.error("Please enter a meeting URL");
        return;
      }
      if (!startTime || !endTime) {
        toast.error("Please set start and end times");
        return;
      }
      if (new Date(endTime) <= new Date(startTime)) {
        toast.error("End time must be after start time");
        return;
      }
    }
    if (uploadActive) {
      toast.error("Please finish uploading the video before saving");
      return;
    }
    const stored = storedRecording(classDetails.video, classDetails.meetingUrl);
    const isNewLink =
      !!videoLink.trim() &&
      (videoLink.trim() !== stored.link || videoType !== stored.source);
    if (isLive && isNewLink && !canPlayLink(videoType, videoLink)) {
      toast.error(
        "Students cannot play this link. Use a Drive or YouTube link",
      );
      return;
    }
    if (
      classType === "RECORDED" &&
      videoType === "HLS" &&
      videoType !== classDetails.video?.videoType &&
      !uploadedVideoId
    ) {
      toast.error("Please finish uploading the video before saving");
      return;
    }

    setTextValue("Updating...");
    try {
      await updateClass.mutateAsync({
        classId: classDetails.id,
        courseId,
        classTitle: classTitle.trim(),
        ...recordingInput({
          isLive,
          source: videoType,
          link: videoLink,
          uploadedId: uploadedVideoId,
          hasUpload,
        }),
        createdAt,
        folderId:
          selectedFolder === "none"
            ? undefined
            : selectedFolder === "new"
              ? undefined
              : selectedFolder,
        folderName: selectedFolder === "new" ? folderName.trim() : undefined,
        classType,
        liveProvider: classType === "LIVE" ? liveProvider : null,
        startTime: isLive && startTime ? toInstant(startTime) : null,
        endTime: isLive && endTime ? toInstant(endTime) : null,
        meetingUrl: classType === "LIVE" ? meetingUrl : null,
        meetingId: classType === "LIVE" ? meetingId || null : null,
        meetingPasscode: classType === "LIVE" ? meetingPasscode || null : null,
      });

      toast.success("Class updated successfully");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Failed to update class");
    } finally {
      setTextValue("Update Class");
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && uploadActive) {
      const ok = window.confirm(
        "An upload is still in progress. Close this dialog and discard it?",
      );
      if (!ok) return;
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle>Edit Class</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 py-3">
          {/* Class Type */}
          <RadioGroup
            value={classType}
            onValueChange={(v) => setClassType(v as "RECORDED" | "LIVE")}
            className="flex gap-3"
          >
            <label
              htmlFor="edit-type-recorded"
              className={`flex flex-1 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
                classType === "RECORDED"
                  ? "border-foreground/30 bg-muted"
                  : "border-border hover:bg-muted/50"
              }`}
            >
              <RadioGroupItem value="RECORDED" id="edit-type-recorded" />
              <Video className="h-4 w-4" />
              Recorded
            </label>
            <label
              htmlFor="edit-type-live"
              className={`flex flex-1 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
                classType === "LIVE"
                  ? "border-foreground/30 bg-muted"
                  : "border-border hover:bg-muted/50"
              }`}
            >
              <RadioGroupItem value="LIVE" id="edit-type-live" />
              <Radio className="h-4 w-4" />
              Live
            </label>
          </RadioGroup>

          <Input
            type="text"
            placeholder="Class title"
            value={classTitle}
            onChange={(e) => setClassTitle(e.target.value)}
          />

          {!isLive && recordingFields}

          {classType === "LIVE" && (
            <>
              <RadioGroup
                value={liveProvider}
                onValueChange={(v) =>
                  setLiveProvider(v as "ZOOM" | "GOOGLE_MEET")
                }
                className="flex gap-3"
              >
                <label
                  htmlFor="edit-provider-zoom"
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
                    liveProvider === "ZOOM"
                      ? "border-foreground/30 bg-muted"
                      : "border-border hover:bg-muted/50"
                  }`}
                >
                  <RadioGroupItem
                    value="ZOOM"
                    id="edit-provider-zoom"
                    className="sr-only"
                  />
                  <Video className="h-3.5 w-3.5" />
                  Zoom
                </label>
                <label
                  htmlFor="edit-provider-meet"
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
                    liveProvider === "GOOGLE_MEET"
                      ? "border-foreground/30 bg-muted"
                      : "border-border hover:bg-muted/50"
                  }`}
                >
                  <RadioGroupItem
                    value="GOOGLE_MEET"
                    id="edit-provider-meet"
                    className="sr-only"
                  />
                  <Phone className="h-3.5 w-3.5" />
                  Google Meet
                </label>
              </RadioGroup>

              <Input
                type="url"
                placeholder={
                  liveProvider === "ZOOM"
                    ? "Paste Zoom meeting link"
                    : "Paste Google Meet link"
                }
                value={meetingUrl}
                onChange={(e) => handleMeetingUrlChange(e.target.value)}
              />

              <div className="grid grid-cols-2 gap-3">
                <Input
                  type="text"
                  placeholder="Meeting ID"
                  value={meetingId}
                  onChange={(e) => setMeetingId(e.target.value)}
                />
                <Input
                  type="text"
                  placeholder="Passcode"
                  value={meetingPasscode}
                  onChange={(e) => setMeetingPasscode(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-muted-foreground text-xs">
                    Start time
                  </Label>
                  <Input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-muted-foreground text-xs">
                    End time
                  </Label>
                  <Input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </div>

              {takesRecording({
                startTime,
                hasRecording: hasUpload || !!uploadedVideoId || !!videoLink,
              }) && (
                <div className="space-y-2">
                  <Label className="text-muted-foreground text-xs">
                    Recording (optional)
                  </Label>
                  {recordingFields}
                </div>
              )}
            </>
          )}

          <Input
            type="date"
            value={createdAt}
            onChange={(e) => setCreatedAt(e.target.value)}
          />

          <Select value={selectedFolder} onValueChange={setSelectedFolder}>
            <SelectTrigger>
              <SelectValue placeholder="Folder (optional)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No Folder</SelectItem>
              <SelectItem value="new">Create New Folder</SelectItem>
              {folders.map((folder) => (
                <SelectItem key={folder.id} value={folder.id}>
                  {folder.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedFolder === "new" && (
            <Input
              type="text"
              placeholder="Folder name"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
            />
          )}

          {classType === "RECORDED" &&
            videoType === "HLS" &&
            classDetails.video?.videoType !== "HLS" &&
            !uploadedVideoId && (
              <p className="text-muted-foreground -mt-1 text-[11px]">
                Upload a video file above before saving.
              </p>
            )}

          <Button
            disabled={
              !classTitle ||
              textValue === "Updating..." ||
              (classType === "RECORDED" &&
                videoType === "HLS" &&
                classDetails.video?.videoType !== "HLS" &&
                !uploadedVideoId)
            }
            className="w-full cursor-pointer gap-2"
            onClick={handleUpdateClass}
          >
            <Plus className="h-4 w-4" />
            {textValue}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EditClassDialog;
