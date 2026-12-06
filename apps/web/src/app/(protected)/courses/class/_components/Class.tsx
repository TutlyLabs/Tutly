"use client";

import type { Attachment } from "@tutly/db/browser";
import { FileType } from "@tutly/db/browser";
import dayjs from "dayjs";
import { useEffect, useState, useRef } from "react";
import { toast } from "sonner";
import Link from "next/link";
import {
  Bookmark,
  Clock,
  ExternalLink,
  Link2,
  Menu,
  MessageSquare,
  MoreVertical,
  NotebookPen,
  Pencil,
  Plus,
  Tag,
  Trash2,
  Upload,
  VideoOff,
  X,
} from "lucide-react";
import { useDebounce } from "use-debounce";
import { useRouter } from "next/navigation";

import VideoPlayer from "./videoEmbeds/VideoPlayer";
import HlsVideoPlayer from "./videoEmbeds/HlsVideoPlayer";
import LiveClassBanner from "./LiveClassBanner";
import RichTextEditor from "@/components/editor/RichTextEditor";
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
import { Badge } from "@tutly/ui/badge";
import { Button, buttonVariants } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@tutly/ui/dropdown-menu";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { PageHeader } from "@tutly/ui/page-header";
import { ScrollArea } from "@tutly/ui/scroll-area";
import { api } from "@/trpc/react";
import { Skeleton } from "@tutly/ui/skeleton";
import { cn } from "@tutly/utils";

import EditClassDialog from "./EditClassDialog";
import NewAttachmentPage from "./NewAssignments";
import LinkAssignmentDialog from "./LinkAssignmentDialog";
import AttendanceIndicator from "./AttendanceIndicator";
import StudentAttendanceIndicator from "./StudentAttendanceIndicator";

interface ClassProps {
  courseId: string;
  classId: string;
  currentUser: {
    id: string;
    role: string;
    username: string;
    adminForCourses?: { id: string }[];
  };
  onOpenClassMenu?: () => void;
}

export default function Class({
  courseId,
  classId,
  currentUser,
  onOpenClassMenu,
}: ClassProps) {
  const [selectedAttachment, setSelectedAttachment] =
    useState<Attachment | null>(null);
  const [isAddAssignmentDialogOpen, setIsAddAssignmentDialogOpen] =
    useState(false);
  const [isLinkAssignmentDialogOpen, setIsLinkAssignmentDialogOpen] =
    useState(false);
  const [isEditAssignmentDialogOpen, setIsEditAssignmentDialogOpen] =
    useState(false);
  const [isDeleteAssignmentDialogOpen, setIsDeleteAssignmentDialogOpen] =
    useState(false);
  const [isEditClassDialogOpen, setIsEditClassDialogOpen] = useState(false);
  const [isDeleteClassDialogOpen, setIsDeleteClassDialogOpen] = useState(false);
  const [classDeletionInfo, setClassDeletionInfo] = useState<{
    attachmentsCount: number;
    attendanceCount: number;
    notesCount: number;
    totalSubmissions: number;
  } | null>(null);
  const [notes, setNotes] = useState("");
  const [notesJson, setNotesJson] = useState<any>(null);
  const [debouncedNotes] = useDebounce(notes, 1000);
  const [debouncedNotesJson] = useDebounce(notesJson, 1000);
  const [notesStatus, setNotesStatus] = useState("");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const router = useRouter();
  const [tags, setTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  const [isAddingTag, setIsAddingTag] = useState(false);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const [isClearNotesDialogOpen, setIsClearNotesDialogOpen] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  const prevValuesRef = useRef<{
    description: string;
    descriptionJson: any;
    tags: string[];
  } | null>(null);

  const { data: classes } = api.classes.getClassesByCourseId.useQuery({
    courseId,
  });
  const { data: courseGroup } = api.chat.getCourseGroup.useQuery({ courseId });
  const { data: classDetails } = api.classes.getClassDetails.useQuery({
    id: classId,
  });
  const { data: notesData } = api.notes.getNote.useQuery({
    userId: currentUser.id,
    objectId: classId,
  });
  const { data: bookmarkData } = api.bookmarks.getBookmark.useQuery({
    userId: currentUser.id,
    objectId: classId,
  });

  const { data: attendanceData } =
    api.attendances.viewAttendanceByClassId.useQuery(
      { classId },
      { enabled: currentUser.role !== "STUDENT" },
    );

  const { data: studentAttendanceData } =
    api.attendances.getStudentAttendanceByClassId.useQuery(
      { classId },
      { enabled: currentUser.role === "STUDENT" },
    );

  useEffect(() => {
    if (notesData) {
      const description = notesData.description ?? "";
      const descriptionJson = notesData.descriptionJson ?? null;
      const tagsData = notesData.tags;

      setNotes(description);
      setNotesJson(descriptionJson);
      setTags(tagsData);

      prevValuesRef.current = {
        description,
        descriptionJson,
        tags: tagsData,
      };
    }
  }, [notesData]);

  const updateNote = api.notes.updateNote.useMutation();
  const toggleBookmark = api.bookmarks.toggleBookmark.useMutation();
  const deleteAttachment = api.attachments.deleteAttachment.useMutation();
  const deleteClass = api.classes.deleteClass.useMutation();
  const { refetch: fetchClassDeletionInfo } =
    api.classes.getClassDeletionInfo.useQuery({ classId }, { enabled: false });

  useEffect(() => {
    if (isInitialLoad) {
      setIsInitialLoad(false);
      return;
    }

    const timer = setTimeout(() => {
      const saveNotes = async () => {
        if (!debouncedNotesJson) {
          return;
        }

        if (prevValuesRef.current) {
          const hasJsonChanged =
            JSON.stringify(debouncedNotesJson) !==
            JSON.stringify(prevValuesRef.current.descriptionJson);
          const hasTagsChanged =
            JSON.stringify(tags) !== JSON.stringify(prevValuesRef.current.tags);

          if (!hasJsonChanged && !hasTagsChanged) {
            return;
          }
        }

        try {
          setNotesStatus("Saving...");
          await updateNote.mutateAsync({
            objectId: classId,
            category: "CLASS",
            description: null,
            descriptionJson: debouncedNotesJson,
            tags: tags,
            causedObjects: { classId: classId, courseId: courseId },
          });

          prevValuesRef.current = {
            description: "",
            descriptionJson: debouncedNotesJson,
            tags: tags,
          };

          setLastSaved(new Date());
          setNotesStatus("Saved");
        } catch (error) {
          setNotesStatus("Failed to save");
        }
      };

      void saveNotes();
    }, 2000);

    return () => clearTimeout(timer);
  }, [
    debouncedNotes,
    debouncedNotesJson,
    classId,
    tags,
    isInitialLoad,
    updateNote,
    courseId,
    notesData,
  ]);

  if (!classDetails) {
    return (
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="-mx-4 aspect-video w-auto rounded-none sm:mx-0 sm:rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-64 max-w-full" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="bg-card rounded-xl border shadow-xs xl:row-span-2">
          <div className="border-b px-4 py-3">
            <Skeleton className="h-5 w-28" />
          </div>
          <div className="divide-y">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="size-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-card rounded-xl border p-4 shadow-xs sm:p-5">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-4 h-40 w-full" />
        </div>
      </div>
    );
  }

  const {
    video,
    title,
    createdAt,
    attachments,
    classType,
    liveProvider,
    startTime,
    endTime,
    meetingUrl,
    meetingId,
    meetingPasscode,
  } = classDetails;
  const { videoLink, videoType } = video ?? {};
  const isBookmarked = !!bookmarkData;
  const isLiveClass = classType === "LIVE";

  const isCourseAdmin = currentUser?.adminForCourses?.some(
    (course: { id: string }) => course.id === courseId,
  );
  const haveAdminAccess = currentUser.role == "INSTRUCTOR" || isCourseAdmin;

  const getVideoId = () => {
    if (!videoLink || !videoType) return null;

    const PATTERNS = {
      YOUTUBE:
        /(?:youtube\.com\/(?:[^/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
      DRIVE: /\/file\/d\/([^/]+)/,
    };

    const pattern = PATTERNS[videoType as keyof typeof PATTERNS];
    if (!pattern) return null;

    const match = videoLink.match(pattern);
    return match ? match[1] : null;
  };

  const videoId = getVideoId();

  const openVideoInNewTab = () => {
    if (isLiveClass && meetingUrl) {
      window.open(meetingUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (!videoId || !videoType) return;
    const url =
      videoType === "DRIVE"
        ? `https://drive.google.com/file/d/${videoId}/view`
        : `https://www.youtube.com/watch?v=${videoId}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const renderVideo = () => {
    if (videoType === "HLS" && video) {
      return (
        <HlsVideoPlayer
          videoId={video.id}
          initialStatus={video.status ?? null}
          initialPlaylistUrl={video.hlsPlaylistUrl ?? null}
          initialThumbnailUrl={video.thumbnailUrl ?? null}
          initialDuration={video.duration ?? null}
          classTitle={title}
          classId={classId}
          courseId={courseId}
          isStaff={haveAdminAccess}
          viewerLabel={currentUser.username}
        />
      );
    }

    if (!videoId) {
      return (
        <EmptyState
          icon={<VideoOff />}
          title="No video yet"
          description="The recording for this class has not been added."
          className="h-full py-0"
        />
      );
    }

    return (
      <VideoPlayer
        videoId={videoId}
        videoType={videoType as "YOUTUBE" | "DRIVE"}
      />
    );
  };

  const renderAttachmentLink = (attachment: Attachment) => {
    if (attachment.attachmentType === "ASSIGNMENT") {
      return (
        <Link
          href={`/assignments/detail?id=${attachment.id}`}
          aria-label="Open assignment"
          title="Open assignment"
          className="text-muted-foreground hover:bg-accent hover:text-foreground inline-flex size-8 items-center justify-center rounded-md transition-colors"
        >
          <ExternalLink className="size-4" />
        </Link>
      );
    }

    if (attachment.link) {
      return (
        <Link
          href={attachment.link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open link"
          title="Open link"
          className="text-muted-foreground hover:bg-accent hover:text-foreground inline-flex size-8 items-center justify-center rounded-md transition-colors"
        >
          <ExternalLink className="size-4" />
        </Link>
      );
    }

    return null;
  };

  const handleDelete = async () => {
    try {
      if (!selectedAttachment?.id) return;
      await deleteAttachment.mutateAsync({
        id: selectedAttachment.id,
      });
      toast.success("Assignment deleted successfully");
      router.refresh();
    } catch (error) {
      toast.error("Failed to delete assignment");
    }
  };

  const handleDeleteClass = async () => {
    try {
      await deleteClass.mutateAsync({
        classId: classId,
      });
      toast.success("Class deleted successfully");
      setIsDeleteClassDialogOpen(false);
      router.push(`/courses/detail?id=${courseId}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete class",
      );
    }
  };

  const toggleBookMark = async () => {
    try {
      const { bookmarked } = await toggleBookmark.mutateAsync({
        objectId: classId,
        category: "CLASS",
        causedObjects: { classId: classId, courseId: courseId },
      });

      toast.success(bookmarked ? "Bookmark added" : "Bookmark removed");
      router.refresh();
    } catch (error) {
      toast.error("Failed to toggle bookmark");
    }
  };

  const addTag = () => {
    const trimmed = newTag.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags([...tags, trimmed]);
      setNewTag("");
    }
    setIsAddingTag(false);
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter((tag) => tag !== tagToRemove));
  };

  const handleClearNotes = async () => {
    try {
      setNotesStatus("Clearing...");
      setNotes("");
      setNotesJson(null);

      await updateNote.mutateAsync({
        objectId: classId,
        category: "CLASS",
        description: null,
        descriptionJson: null,
        tags: [],
        causedObjects: { classId: classId, courseId: courseId },
      });

      setTags([]);
      setLastSaved(new Date());
      setNotesStatus("Cleared");
      setIsClearNotesDialogOpen(false);
      toast.success("Notes cleared successfully");
      router.refresh();
    } catch (error) {
      setNotesStatus("Failed to clear");
      toast.error("Failed to clear notes");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <div
            className={cn(
              "bg-muted -mx-4 overflow-hidden sm:mx-0 sm:rounded-xl sm:border",
              isLiveClass ? "sm:aspect-video" : "aspect-video",
            )}
          >
            {isLiveClass ? (
              <LiveClassBanner
                title={title}
                liveProvider={liveProvider ?? null}
                startTime={startTime ?? null}
                endTime={endTime ?? null}
                meetingUrl={meetingUrl ?? null}
                meetingId={meetingId ?? null}
                meetingPasscode={meetingPasscode ?? null}
                isAdmin={haveAdminAccess}
              />
            ) : (
              renderVideo()
            )}
          </div>

          <PageHeader
            className="sm:items-start"
            title={title}
            description={
              <span className="tabular-nums">
                {isLiveClass ? "Live class" : "Recorded lesson"} ·{" "}
                {dayjs(createdAt).format("MMM D, YYYY")}
              </span>
            }
            actions={
              <>
                {onOpenClassMenu && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onOpenClassMenu}
                    aria-label="Open class list"
                  >
                    <Menu />
                    Classes
                  </Button>
                )}

                {currentUser.role === "STUDENT" && (
                  <StudentAttendanceIndicator
                    courseId={courseId}
                    attendance={studentAttendanceData?.attendance ?? undefined}
                    attendanceUploaded={
                      studentAttendanceData?.attendanceUploaded || false
                    }
                  />
                )}

                {haveAdminAccess &&
                  attendanceData?.attendance?.length === 0 && (
                    <Badge variant="muted">
                      <Clock />
                      Attendance not marked
                    </Badge>
                  )}

                <div className="flex items-center">
                  {!isLiveClass && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={openVideoInNewTab}
                      className="size-8"
                      aria-label="Open video in a new tab"
                      title="Open video"
                    >
                      <ExternalLink />
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={toggleBookMark}
                    className="size-8"
                    aria-label={
                      isBookmarked ? "Remove bookmark" : "Add bookmark"
                    }
                    aria-pressed={isBookmarked}
                    title={isBookmarked ? "Bookmarked" : "Bookmark"}
                  >
                    <Bookmark
                      className={
                        isBookmarked ? "text-primary fill-current" : undefined
                      }
                    />
                  </Button>

                  {courseGroup && (
                    <Button
                      asChild
                      variant="ghost"
                      size="icon"
                      className="size-8"
                    >
                      <Link
                        href={`/community?g=${courseGroup.groupId}`}
                        aria-label="Course chat"
                        title="Course chat"
                      >
                        <MessageSquare />
                      </Link>
                    </Button>
                  )}

                  {haveAdminAccess &&
                    attendanceData?.attendance?.length === 0 && (
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="size-8"
                      >
                        <Link
                          href={`/tutor/attendance?courseId=${courseId}&classId=${classId}`}
                          target="_blank"
                          aria-label="Upload attendance"
                          title="Upload attendance"
                        >
                          <Upload />
                        </Link>
                      </Button>
                    )}

                  {haveAdminAccess && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setIsEditClassDialogOpen(true)}
                        className="size-8"
                        aria-label="Edit class"
                        title="Edit class"
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={async () => {
                          const result = await fetchClassDeletionInfo();
                          if (result.data) {
                            setClassDeletionInfo(result.data);
                          }
                          setIsDeleteClassDialogOpen(true);
                        }}
                        className="text-destructive hover:bg-destructive/12 hover:text-destructive size-8"
                        aria-label="Delete class"
                        title="Delete class"
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                </div>
              </>
            }
          />

          {currentUser.role !== "STUDENT" && (
            <div className="overflow-x-auto">
              <AttendanceIndicator
                classId={classId}
                attendance={attendanceData?.attendance || []}
                present={attendanceData?.present || 0}
                totalEnrolledStudents={
                  attendanceData?.totalEnrolledStudents || 0
                }
                notAttendedStudents={attendanceData?.notAttendedStudents || []}
                role={currentUser.role}
                courseId={courseId}
              />
            </div>
          )}
        </div>

        <Card className="self-start overflow-hidden xl:row-span-2">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <h2 className="text-foreground text-base font-semibold">
              Assignments
              {attachments?.length ? (
                <span className="text-muted-foreground ml-2 text-xs font-medium tabular-nums">
                  {attachments.length}
                </span>
              ) : null}
            </h2>
            {haveAdminAccess && (
              <>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm">
                      <Plus />
                      Add
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem
                      onSelect={() => setIsAddAssignmentDialogOpen(true)}
                    >
                      <Plus />
                      Create new assignment
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => setIsLinkAssignmentDialogOpen(true)}
                    >
                      <Link2 />
                      Link existing assignment
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Dialog
                  open={isAddAssignmentDialogOpen}
                  onOpenChange={setIsAddAssignmentDialogOpen}
                >
                  <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-5xl">
                    <DialogHeader>
                      <DialogTitle>Create assignment</DialogTitle>
                      <DialogDescription>
                        Create a new assignment for this class.
                      </DialogDescription>
                    </DialogHeader>
                    <ScrollArea className="max-h-[70vh] overflow-y-auto">
                      <NewAttachmentPage
                        classes={classes}
                        courseId={courseId}
                        classId={classId}
                        onCancel={() => {
                          setIsAddAssignmentDialogOpen(false);
                        }}
                        onComplete={() => {
                          setIsAddAssignmentDialogOpen(false);
                          router.refresh();
                        }}
                      />
                    </ScrollArea>
                  </DialogContent>
                </Dialog>

                <LinkAssignmentDialog
                  open={isLinkAssignmentDialogOpen}
                  onOpenChange={setIsLinkAssignmentDialogOpen}
                  courseId={courseId}
                  classId={classId}
                />
              </>
            )}
          </div>
          {!attachments?.length ? (
            <EmptyState
              icon={<NotebookPen />}
              title="No assignments yet"
              description={
                haveAdminAccess
                  ? "Create a new assignment or link an existing one to this class."
                  : "Assignments for this class will show up here."
              }
              className="py-10"
            />
          ) : (
            <ul className="divide-y">
              {attachments.map((attachment, index) => (
                <li
                  key={index}
                  className="hover:bg-muted/60 flex items-center gap-3 px-4 py-3 transition-colors"
                >
                  <div className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg">
                    <NotebookPen className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate text-sm font-medium">
                      {attachment.title}
                    </p>
                    <p className="text-muted-foreground mt-0.5 truncate text-xs tabular-nums">
                      <span className="capitalize">
                        {attachment.attachmentType.toLowerCase()}
                      </span>
                      {attachment.attachmentType === "ASSIGNMENT" &&
                        attachment.dueDate &&
                        ` · Due ${dayjs(attachment.dueDate).format("MMM D, YYYY")}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    {renderAttachmentLink(attachment)}
                    {haveAdminAccess && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label="Attachment options"
                          >
                            <MoreVertical />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => {
                              setSelectedAttachment(attachment);
                              setIsEditAssignmentDialogOpen(true);
                            }}
                            className="cursor-pointer"
                          >
                            <Pencil />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive cursor-pointer"
                            onClick={() => {
                              setSelectedAttachment(attachment);
                              setIsDeleteAssignmentDialogOpen(true);
                            }}
                          >
                            <Trash2 className="text-destructive" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="min-w-0 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="text-foreground text-base font-semibold">
                Class notes
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="gap-1.5">
                    {tag}
                    <button
                      onClick={() => removeTag(tag)}
                      className="hover:text-destructive cursor-pointer"
                      aria-label={`Remove ${tag}`}
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
                {isAddingTag ? (
                  <div className="flex items-center gap-1.5">
                    <Input
                      ref={tagInputRef}
                      type="text"
                      autoFocus
                      placeholder="Tag name…"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") addTag();
                        if (e.key === "Escape") {
                          setNewTag("");
                          setIsAddingTag(false);
                        }
                      }}
                      onBlur={() => {
                        if (!newTag.trim()) setIsAddingTag(false);
                      }}
                      className="h-8 w-32"
                    />
                    <Button variant="outline" size="sm" onClick={addTag}>
                      Save
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsAddingTag(true)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Tag />
                    Add tag
                  </Button>
                )}
              </div>
            </div>
            <div className="text-muted-foreground flex items-center gap-2 text-xs">
              {notesStatus && <span>{notesStatus}</span>}
              {lastSaved && (
                <span className="hidden sm:inline">
                  Last saved {dayjs(lastSaved).fromNow()}
                </span>
              )}
              {notes && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsClearNotesDialogOpen(true)}
                  className="text-destructive hover:bg-destructive/12 hover:text-destructive"
                >
                  <Trash2 />
                  Clear
                </Button>
              )}
            </div>
          </div>

          {notesData ? (
            <RichTextEditor
              initialValue={notesJson ?? notes ?? ""}
              onChange={(jsonValue: string) => {
                setNotesJson(jsonValue ? JSON.parse(jsonValue) : null);
              }}
              height="min-h-[200px]"
              allowUpload={true}
              fileUploadOptions={{
                fileType: FileType.NOTES,
                associatingId: classId,
                allowedExtensions: ["jpeg", "jpg", "png", "gif", "svg", "webp"],
              }}
            />
          ) : (
            <Skeleton className="h-[200px] w-full rounded-md" />
          )}
        </Card>
      </div>

      {/* Edit class Dialog */}
      <EditClassDialog
        isOpen={isEditClassDialogOpen}
        onOpenChange={setIsEditClassDialogOpen}
        courseId={courseId}
        classDetails={classDetails}
      />

      {/* Edit Assignment Dialog */}
      <Dialog
        open={isEditAssignmentDialogOpen}
        onOpenChange={setIsEditAssignmentDialogOpen}
      >
        <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Edit assignment</DialogTitle>
            <DialogDescription>
              Modify the details of the selected assignment.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[70vh] overflow-y-auto">
            <NewAttachmentPage
              classes={classes}
              courseId={courseId}
              classId={classId}
              isEditing
              attachment={selectedAttachment ?? undefined}
              onCancel={() => {
                setIsEditAssignmentDialogOpen(false);
              }}
              onComplete={() => {
                setIsEditAssignmentDialogOpen(false);
                router.refresh();
              }}
            />
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Delete Alert Dialog */}
      <AlertDialog
        open={isDeleteAssignmentDialogOpen}
        onOpenChange={setIsDeleteAssignmentDialogOpen}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this assignment?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the
              assignment.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className={buttonVariants({ variant: "destructive" })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Clear Notes Alert Dialog */}
      <AlertDialog
        open={isClearNotesDialogOpen}
        onOpenChange={setIsClearNotesDialogOpen}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Clear notes?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete your notes for this class. This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearNotes}
              className={buttonVariants({ variant: "destructive" })}
            >
              Clear notes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Class Alert Dialog */}
      <AlertDialog
        open={isDeleteClassDialogOpen}
        onOpenChange={(open) => {
          setIsDeleteClassDialogOpen(open);
          if (!open) {
            setClassDeletionInfo(null);
          }
        }}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete class</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>
                  Are you sure you want to delete &quot;{title}&quot;? This
                  action cannot be undone.
                </p>
                {classDeletionInfo ? (
                  <div className="bg-destructive/12 space-y-2 rounded-md p-4">
                    <p className="text-destructive text-sm font-semibold">
                      This will permanently delete:
                    </p>
                    <ul className="text-foreground list-inside list-disc space-y-1 text-sm">
                      <li>
                        {classDeletionInfo.attachmentsCount}{" "}
                        {classDeletionInfo.attachmentsCount === 1
                          ? "attachment"
                          : "attachments"}
                      </li>
                      {classDeletionInfo.totalSubmissions > 0 && (
                        <li>
                          {classDeletionInfo.totalSubmissions}{" "}
                          {classDeletionInfo.totalSubmissions === 1
                            ? "submission"
                            : "submissions"}
                        </li>
                      )}
                      <li>
                        {classDeletionInfo.attendanceCount} attendance{" "}
                        {classDeletionInfo.attendanceCount === 1
                          ? "record"
                          : "records"}
                      </li>
                      <li>
                        {classDeletionInfo.notesCount}{" "}
                        {classDeletionInfo.notesCount === 1 ? "note" : "notes"}
                      </li>
                      <li>Video and all class data</li>
                    </ul>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    Loading deletion information...
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteClass}
              disabled={!classDeletionInfo}
              className={buttonVariants({ variant: "destructive" })}
            >
              Delete class
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
