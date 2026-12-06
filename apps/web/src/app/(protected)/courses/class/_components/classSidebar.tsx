"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  MonitorPlay,
} from "lucide-react";
import Link from "next/link";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { ScrollArea } from "@tutly/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tutly/ui/tooltip";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@tutly/utils";

import ManageFolders from "./ManageFolders";
import NewClassDialog from "./newClass";
import NewAssignmentDialog from "./NewAssignmentDialog";
import { api, type RouterOutputs } from "@/trpc/react";

type ClassListItem = RouterOutputs["classes"]["getClassesByCourseId"][number];
import { useSearchParams } from "next/navigation";

function ClassSidebar({
  courseId,
  title,
  currentUser,
  isCourseAdmin = false,
  mobileFull = false,
}: {
  courseId: string;
  title: string;
  currentUser: SessionUser;
  isCourseAdmin: boolean;
  mobileFull?: boolean;
}) {
  const [openFolders, setOpenFolders] = useState<string[]>([]);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const sp = useSearchParams();
  const currentClassId = sp.get("classId");

  const { data } = api.classes.getClassesByCourseId.useQuery({ courseId });
  const classes = data ?? [];

  useEffect(() => {
    const currentClass = classes.find((c) => c.id === currentClassId);
    if (
      currentClass?.folderId &&
      !openFolders.includes(currentClass.folderId)
    ) {
      setOpenFolders([...openFolders, currentClass.folderId]);
    }
  }, [currentClassId, classes, openFolders]);

  // Group classes by folder
  const { folderClasses, unfolderClasses } = classes.reduce(
    (acc, classItem) => {
      if (classItem.folderId) {
        acc.folderClasses[classItem.folderId] =
          acc.folderClasses[classItem.folderId] ?? [];
        acc.folderClasses[classItem.folderId]!.push(classItem);
      } else {
        acc.unfolderClasses.push(classItem);
      }
      return acc;
    },
    {
      folderClasses: {} as Record<string, ClassListItem[]>,
      unfolderClasses: [] as ClassListItem[],
    },
  );

  const getLiveStatus = (classItem: ClassListItem) => {
    const ct = classItem.classType;
    if (ct !== "LIVE") return null;
    const now = new Date();
    const start = classItem.startTime ? new Date(classItem.startTime) : null;
    const end = classItem.endTime ? new Date(classItem.endTime) : null;
    if (start && end && now >= start && now <= end) return "live";
    if (start && now < start) return "upcoming";
    return null;
  };

  const renderClassButton = (classItem: ClassListItem) => {
    const liveStatus = getLiveStatus(classItem);
    return (
      <div key={classItem.id} className="relative flex items-center gap-1">
        <Button
          variant="ghost"
          asChild
          className={cn(
            "h-auto min-h-9 w-full justify-start gap-2 py-2 font-normal",
            currentClassId === classItem.id &&
              "bg-accent text-foreground font-medium",
          )}
        >
          <Link
            href={`/courses/class?id=${courseId}&classId=${classItem.id}`}
            aria-current={currentClassId === classItem.id ? "page" : undefined}
          >
            <MonitorPlay
              className={cn(
                currentClassId === classItem.id
                  ? "text-primary"
                  : "text-muted-foreground",
              )}
            />
            <span className="flex-1 truncate text-left">{classItem.title}</span>
            {liveStatus === "live" && (
              <Badge variant="danger" className="ml-auto">
                <span className="bg-destructive inline-block size-1.5 animate-pulse rounded-full" />
                Live
              </Badge>
            )}
            {liveStatus === "upcoming" && (
              <Clock
                className="text-muted-foreground ml-auto"
                aria-label="Upcoming"
              />
            )}
          </Link>
        </Button>
      </div>
    );
  };

  return (
    <div className={cn("relative z-10 h-full", mobileFull && "w-full")}>
      <div
        className={cn(
          "transition-all duration-300 ease-in-out",
          mobileFull ? "w-full" : isCollapsed ? "w-0" : "w-[220px]",
          mobileFull
            ? "bg-background flex h-full flex-col"
            : "bg-background flex h-full flex-col border-r",
        )}
      >
        {!mobileFull && (
          <div className={cn("border-b px-4 py-3", isCollapsed && "hidden")}>
            <Link
              href={`/courses/detail?id=${courseId}`}
              className="underline-offset-4 hover:underline"
            >
              <h2 className="text-foreground text-sm font-semibold">{title}</h2>
            </Link>
          </div>
        )}
        {(currentUser?.role === "INSTRUCTOR" || isCourseAdmin) && (
          <TooltipProvider>
            <div
              className={cn(
                "flex items-center justify-around border-b px-2 py-2",
                isCollapsed && !mobileFull && "hidden",
              )}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <ManageFolders courseId={courseId} />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Manage folders</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <NewClassDialog courseId={courseId} />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>New class</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <NewAssignmentDialog courseId={courseId} />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>New assignment</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <Button
                      asChild
                      variant="ghost"
                      size="icon"
                      className="size-8"
                    >
                      <Link
                        href={`/tutor/statistics/detail?id=${courseId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Statistics"
                      >
                        <BarChart3 />
                      </Link>
                    </Button>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Statistics</p>
                </TooltipContent>
              </Tooltip>
            </div>
          </TooltipProvider>
        )}

        <ScrollArea
          className={cn("min-h-0 flex-1 px-1", isCollapsed && "hidden")}
        >
          <div className="space-y-1 p-2">
            {Object.entries(folderClasses).map(([folderId, classItems]) => {
              const folder = classes.find(
                (c) => c.folderId === folderId,
              )?.Folder;
              if (!folder) return null;

              const isOpen = openFolders.includes(folder.id);

              return (
                <div key={folder.id} className="space-y-1">
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setOpenFolders(
                        isOpen
                          ? openFolders.filter((id) => id !== folder.id)
                          : [...openFolders, folder.id],
                      )
                    }
                    className="w-full justify-start gap-2 font-medium"
                    aria-expanded={isOpen}
                  >
                    {isOpen ? (
                      <FolderOpen className="text-muted-foreground" />
                    ) : (
                      <Folder className="text-muted-foreground" />
                    )}
                    <span className="truncate">{folder.title}</span>
                    <span className="text-muted-foreground ml-auto text-xs font-normal tabular-nums">
                      {classItems.length}
                    </span>
                  </Button>
                  {isOpen && (
                    <div className="ml-4 space-y-1 border-l pl-2">
                      {classItems.map(renderClassButton)}
                    </div>
                  )}
                </div>
              );
            })}

            {unfolderClasses.length > 0 && (
              <div className="space-y-1">
                {unfolderClasses.map(renderClassButton)}
              </div>
            )}
          </div>
        </ScrollArea>

        {!mobileFull && (
          <Button
            variant="outline"
            size="icon"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label={isCollapsed ? "Show class list" : "Hide class list"}
            className="bg-background absolute top-1/2 -right-4 size-8 rounded-full shadow-sm"
          >
            {isCollapsed ? <ChevronRight /> : <ChevronLeft />}
          </Button>
        )}
      </div>
    </div>
  );
}

export default ClassSidebar;
