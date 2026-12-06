"use client";

import * as React from "react";
import {
  BookOpenIcon,
  CalendarIcon,
  FileTextIcon,
  HelpCircleIcon,
  HomeIcon,
  PlusCircleIcon,
  SearchIcon,
  SettingsIcon,
  TrophyIcon,
  UsersIcon,
  VideoIcon,
  ClockIcon,
  BookMarkedIcon,
  BarChartIcon,
  CodeIcon,
  SparklesIcon,
  LogOutIcon,
  ChevronRightIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useDebounce } from "@tutly/hooks";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@tutly/ui/command";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { Skeleton } from "@tutly/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import type { SessionUser } from "@/lib/auth";
import { useLogout } from "@/hooks/use-logout";
import { api } from "@/trpc/react";
import { cn } from "@tutly/utils";

type CategoryFilter =
  | "all"
  | "courses"
  | "classes"
  | "assignments"
  | "doubts"
  | "users"
  | "schedule";

interface CommandPaletteProps {
  user: SessionUser;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({
  user,
  open,
  onOpenChange,
}: CommandPaletteProps) {
  const router = useRouter();
  const logout = useLogout();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedCategories, setSelectedCategories] = React.useState<
    CategoryFilter[]
  >(["all"]);
  const [activeTab, setActiveTab] = React.useState<"quick" | "browse">("quick");
  const [creationMode, setCreationMode] = React.useState<
    "class" | "assignment" | null
  >(null);
  const debouncedSearch = useDebounce(searchQuery, 300);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Reset search when dialog closes
  React.useEffect(() => {
    if (!open) {
      setSearchQuery("");
      setSelectedCategories(["all"]);
      setActiveTab("quick");
      setCreationMode(null);
    }
  }, [open]);

  // Search query
  const { data: searchResults, isLoading } = api.search.globalSearch.useQuery(
    {
      query: debouncedSearch,
      categories: selectedCategories,
      limit: 8,
    },
    {
      enabled: debouncedSearch.length > 0 && open,
      refetchOnWindowFocus: false,
    },
  );

  // Recent items query
  const { data: recentItems } = api.search.getRecentItems.useQuery(undefined, {
    enabled: open && !debouncedSearch,
    refetchOnWindowFocus: false,
  });

  const toggleCategory = (category: CategoryFilter) => {
    if (category === "all") {
      setSelectedCategories(["all"]);
      setCreationMode(null);
    } else {
      setSelectedCategories((prev) => {
        const filtered = prev.filter((c) => c !== "all");
        if (filtered.includes(category)) {
          const newCategories = filtered.filter((c) => c !== category);
          return newCategories.length === 0 ? ["all"] : newCategories;
        } else {
          return [...filtered, category];
        }
      });

      if (category !== "courses") {
        setCreationMode(null);
      }
    }
  };

  const categoryOptions: {
    value: CategoryFilter;
    label: string;
    icon: React.ElementType;
  }[] = [
    { value: "all", label: "All", icon: SearchIcon },
    { value: "courses", label: "Courses", icon: BookOpenIcon },
    { value: "classes", label: "Classes", icon: VideoIcon },
    { value: "assignments", label: "Assignments", icon: FileTextIcon },
    { value: "doubts", label: "Doubts", icon: HelpCircleIcon },
    { value: "schedule", label: "Schedule", icon: CalendarIcon },
  ];

  if (user.role === "INSTRUCTOR" || user.role === "MENTOR") {
    categoryOptions.push({ value: "users", label: "Users", icon: UsersIcon });
  }

  const handleSelect = React.useCallback(
    (callback: () => void, keepOpen = false) => {
      if (!keepOpen) {
        onOpenChange(false);
      }
      callback();
    },
    [onOpenChange],
  );

  // Derive placeholder from selected categories
  const getPlaceholder = () => {
    if (selectedCategories.includes("all") || selectedCategories.length === 0) {
      if (user.role === "INSTRUCTOR" || user.role === "MENTOR") {
        return "Search students, classes, assignments, or type a command...";
      }
      return "Search courses, classes, assignments, or type a command...";
    }

    const categoryLabels = {
      courses: "courses",
      classes: "classes",
      assignments: "assignments",
      doubts: "doubts",
      users: "students",
      schedule: "events",
    };

    const selectedLabels = selectedCategories
      .filter((cat) => cat !== "all")
      .map((cat) => categoryLabels[cat as keyof typeof categoryLabels] || cat)
      .join(", ");

    if (creationMode === "class") {
      return "Select a course to create class...";
    } else if (creationMode === "assignment") {
      return "Select a course to create assignment...";
    }

    return `Search for ${selectedLabels}...`;
  };

  // Navigation items based on role
  const navigationItems = React.useMemo(() => {
    const baseItems = [
      {
        icon: HomeIcon,
        label: "Dashboard",
        action: () => router.push("/dashboard"),
        keywords: ["home", "overview"],
      },
      {
        icon: BookOpenIcon,
        label: "Courses",
        action: () => router.push("/courses"),
        keywords: ["course", "learn", "study"],
      },
      {
        icon: CalendarIcon,
        label: "Schedule",
        action: () => router.push("/schedule"),
        keywords: ["calendar", "events", "timing"],
      },
      {
        icon: HelpCircleIcon,
        label: "Doubts",
        action: () => router.push("/doubts"),
        keywords: ["questions", "help", "ask"],
      },
      {
        icon: BookMarkedIcon,
        label: "Bookmarks",
        action: () => router.push("/bookmarks"),
        keywords: ["saved", "favorites"],
      },
    ];

    if (user.role === "INSTRUCTOR") {
      baseItems.push(
        {
          icon: UsersIcon,
          label: "Manage Students",
          action: () => router.push("/tutor/manage-students"),
          keywords: ["students", "users", "enrollments"],
        },
        {
          icon: BarChartIcon,
          label: "Statistics",
          action: () => router.push("/tutor/statistics"),
          keywords: ["analytics", "reports", "data"],
        },
        {
          icon: TrophyIcon,
          label: "Leaderboard",
          action: () => router.push("/tutor/leaderboard"),
          keywords: ["rankings", "top", "scores"],
        },
      );
    }

    if (user.role === "STUDENT") {
      baseItems.push(
        {
          icon: TrophyIcon,
          label: "Leaderboard",
          action: () => router.push("/leaderboard"),
          keywords: ["rankings", "top", "scores"],
        },
        {
          icon: CodeIcon,
          label: "Playgrounds",
          action: () => router.push("/playgrounds"),
          keywords: ["code", "practice", "editor"],
        },
      );
    }

    if (user.role === "MENTOR") {
      baseItems.push(
        {
          icon: UsersIcon,
          label: "My Mentees",
          action: () => router.push("/mentor/mentees"),
          keywords: ["students", "mentoring"],
        },
        {
          icon: BarChartIcon,
          label: "Statistics",
          action: () => router.push("/statistics"),
          keywords: ["analytics", "reports", "data"],
        },
      );
    }

    baseItems.push({
      icon: SettingsIcon,
      label: "Settings",
      action: () => router.push("/profile"),
      keywords: ["preferences", "profile", "account"],
    });

    return baseItems;
  }, [user.role, router]);

  // Quick actions (most used - Tab 1)
  const quickActions = React.useMemo(() => {
    const actions = [];

    if (user.role === "INSTRUCTOR") {
      actions.push(
        {
          icon: VideoIcon,
          label: "Create New Class",
          action: () => {
            setSelectedCategories(["courses"]);
            setSearchQuery("");
            setActiveTab("quick");
            setCreationMode("class");
          },
          keepOpen: true,
        },
        {
          icon: FileTextIcon,
          label: "Create Assignment",
          action: () => {
            setSelectedCategories(["courses"]);
            setSearchQuery("");
            setActiveTab("quick");
            setCreationMode("assignment");
          },
          keepOpen: true,
        },
        {
          icon: PlusCircleIcon,
          label: "Create New Course",
          action: () => router.push("/courses?modal=create"),
        },
        {
          icon: BarChartIcon,
          label: "View Statistics",
          action: () => router.push("/tutor/statistics"),
        },
        {
          icon: UsersIcon,
          label: "Manage Students",
          action: () => router.push("/tutor/manage-users"),
        },
      );
    }

    if (user.role === "MENTOR") {
      actions.push(
        {
          icon: UsersIcon,
          label: "View My Mentees",
          action: () => router.push("/tutor/manage-users"),
        },
        {
          icon: FileTextIcon,
          label: "Review Submissions",
          action: () => router.push("/tutor/assignments"),
        },
        {
          icon: HelpCircleIcon,
          label: "View Doubts",
          action: () => router.push("/community"),
        },
      );
    }

    if (user.role === "STUDENT") {
      actions.push(
        {
          icon: TrophyIcon,
          label: "View Leaderboard",
          action: () => router.push("/leaderboard"),
        },
        {
          icon: CodeIcon,
          label: "Open Playgrounds",
          action: () => router.push("/playgrounds"),
        },
        {
          icon: CalendarIcon,
          label: "Check Attendance",
          action: () => router.push("/tutor/attendance"),
        },
      );
    }

    return actions;
  }, [user.role, router]);

  // Browse actions (Tab 2)
  const browseActions = React.useMemo(() => {
    const actions = [];

    if (user.role === "INSTRUCTOR") {
      actions.push(
        {
          icon: UsersIcon,
          label: "Search Students",
          action: () => {
            setSelectedCategories(["users"]);
            setSearchQuery("");
            setActiveTab("quick"); // Switch to quick tab to show search
            // Focus the input after state updates
          },
          keepOpen: true,
        },
        {
          icon: TrophyIcon,
          label: "View Leaderboard",
          action: () => router.push("/tutor/leaderboard"),
        },
        {
          icon: FileTextIcon,
          label: "Review Submissions",
          action: () => router.push("/tutor/assignments"),
        },
        {
          icon: HelpCircleIcon,
          label: "Browse All Doubts",
          action: () => {
            setSelectedCategories(["doubts"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
        {
          icon: CalendarIcon,
          label: "Browse Schedule",
          action: () => {
            setSelectedCategories(["schedule"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
        {
          icon: BookOpenIcon,
          label: "Browse All Courses",
          action: () => {
            setSelectedCategories(["courses"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
        {
          icon: VideoIcon,
          label: "Browse All Classes",
          action: () => {
            setSelectedCategories(["classes"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
        {
          icon: FileTextIcon,
          label: "Browse All Assignments",
          action: () => {
            setSelectedCategories(["assignments"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
      );
    }

    if (user.role === "MENTOR") {
      actions.push(
        {
          icon: BarChartIcon,
          label: "View Statistics",
          action: () => router.push("/tutor/statistics"),
        },
        {
          icon: CalendarIcon,
          label: "Browse Schedule",
          action: () => {
            setSelectedCategories(["schedule"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
        {
          icon: BookOpenIcon,
          label: "Browse Courses",
          action: () => {
            setSelectedCategories(["courses"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
      );
    }

    if (user.role === "STUDENT") {
      actions.push(
        {
          icon: FileTextIcon,
          label: "Browse My Assignments",
          action: () => {
            setSelectedCategories(["assignments"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
        {
          icon: HelpCircleIcon,
          label: "My Doubts",
          action: () => router.push("/community"),
        },
        {
          icon: BookMarkedIcon,
          label: "View Bookmarks",
          action: () => router.push("/bookmarks"),
        },
        {
          icon: CalendarIcon,
          label: "Browse Schedule",
          action: () => {
            setSelectedCategories(["schedule"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
        {
          icon: BookOpenIcon,
          label: "Browse Courses",
          action: () => {
            setSelectedCategories(["courses"]);
            setSearchQuery("");
            setActiveTab("quick");
          },
          keepOpen: true,
        },
      );
    }

    return actions;
  }, [user.role, router, setSelectedCategories, setSearchQuery]);

  // System actions (always available)
  const systemActions = React.useMemo(() => {
    return [
      {
        icon: SettingsIcon,
        label: "Open Settings",
        action: () => router.push("/profile"),
        keywords: ["settings", "preferences", "profile"],
      },
      {
        icon: BookMarkedIcon,
        label: "View Bookmarks",
        action: () => router.push("/bookmarks"),
        keywords: ["bookmarks", "saved", "favorites"],
      },
      {
        icon: LogOutIcon,
        label: "Sign Out",
        action: () => logout(),
        keywords: ["logout", "sign out", "exit"],
      },
    ];
  }, [router]);

  const hasResults = React.useMemo(() => {
    if (!searchResults) return false;
    const { courses, classes, assignments, doubts, users, schedule } =
      searchResults;
    return (
      courses.length > 0 ||
      classes.length > 0 ||
      assignments.length > 0 ||
      doubts.length > 0 ||
      users.length > 0 ||
      schedule.length > 0
    );
  }, [searchResults]);

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      showCloseButton={false}
      shouldFilter={false}
    >
      <CommandInput
        ref={inputRef}
        placeholder={getPlaceholder()}
        value={searchQuery}
        onValueChange={setSearchQuery}
      />

      {!debouncedSearch &&
        (selectedCategories.includes("all") ||
          selectedCategories.length === 0) &&
        !creationMode && (
          <div className="border-b px-3 py-2">
            <Tabs
              value={activeTab}
              onValueChange={(value) =>
                setActiveTab(value === "browse" ? "browse" : "quick")
              }
            >
              <TabsList className="w-full">
                <TabsTrigger value="quick" className="flex-1">
                  Quick access
                </TabsTrigger>
                <TabsTrigger value="browse" className="flex-1">
                  Browse
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        )}

      {(debouncedSearch ||
        (selectedCategories.length > 0 &&
          !selectedCategories.includes("all")) ||
        creationMode) && (
        <div className="flex flex-wrap gap-1.5 border-b px-3 py-2">
          {categoryOptions.map((category) => {
            const isSelected = selectedCategories.includes(category.value);
            const Icon = category.icon;
            return (
              <Button
                key={category.value}
                type="button"
                size="sm"
                variant={isSelected ? "default" : "outline"}
                aria-pressed={isSelected}
                onClick={() => toggleCategory(category.value)}
                className="h-7 rounded-full px-2.5 text-xs has-[>svg]:px-2.5"
              >
                <Icon className="size-3.5" />
                {category.label}
              </Button>
            );
          })}
        </div>
      )}

      <CommandList>
        {isLoading && (
          <div className="space-y-1 p-2" role="status" aria-label="Searching">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex h-9 items-center gap-2 px-2">
                <Skeleton className="size-4 shrink-0" />
                <Skeleton className={i % 2 === 0 ? "h-4 w-1/2" : "h-4 w-1/3"} />
              </div>
            ))}
          </div>
        )}

        {!isLoading && debouncedSearch && !hasResults && (
          <CommandEmpty className="p-0">
            <EmptyState
              className="py-8"
              icon={<SearchIcon />}
              title={<>No results for &quot;{debouncedSearch}&quot;</>}
              description="Try a different keyword or change the filters above."
            />
          </CommandEmpty>
        )}

        {/* Search Results */}
        {debouncedSearch && searchResults && (
          <>
            {/* Courses */}
            {searchResults.courses.length > 0 && (
              <>
                <CommandGroup heading="Courses">
                  {searchResults.courses.map((course) => (
                    <CommandItem
                      className="min-h-9"
                      key={course.id}
                      onSelect={() => {
                        if (creationMode === "class") {
                          handleSelect(
                            () =>
                              router.push(`/courses/classes?id=${course.id}`),
                            true,
                          );
                        } else if (creationMode === "assignment") {
                          handleSelect(
                            () =>
                              router.push(`/courses/classes?id=${course.id}`),
                            true,
                          );
                        } else {
                          handleSelect(() =>
                            router.push(`/courses/detail?id=${course.id}`),
                          );
                        }
                      }}
                    >
                      <BookOpenIcon className="size-4" />
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          {course.title}
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {creationMode && (
                            <ChevronRightIcon className="size-4" />
                          )}
                          <Badge variant="secondary" className="text-xs">
                            {course._count.classes} classes
                          </Badge>
                          {(user.role === "INSTRUCTOR" ||
                            user.role === "MENTOR") && (
                            <Badge variant="outline" className="text-xs">
                              {course._count.enrolledUsers} students
                            </Badge>
                          )}
                        </div>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}

            {/* Classes */}
            {searchResults.classes.length > 0 && (
              <>
                <CommandGroup heading="Classes">
                  {searchResults.classes.map((cls) => (
                    <CommandItem
                      className="min-h-9"
                      key={cls.id}
                      onSelect={() =>
                        handleSelect(() =>
                          router.push(
                            `/courses/class?id=${cls.courseId}&classId=${cls.id}`,
                          ),
                        )
                      }
                    >
                      <VideoIcon className="size-4" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {cls.title}
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          {cls.course?.title}
                        </span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}

            {/* Assignments */}
            {searchResults.assignments.length > 0 && (
              <>
                <CommandGroup heading="Assignments">
                  {searchResults.assignments.map((assignment) => (
                    <CommandItem
                      className="min-h-9"
                      key={assignment.id}
                      onSelect={() =>
                        handleSelect(() =>
                          router.push(
                            `/assignments/detail?id=${assignment.id}`,
                          ),
                        )
                      }
                    >
                      <FileTextIcon className="size-4" />
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">
                            {assignment.title}
                          </span>
                          <span className="text-muted-foreground truncate text-xs">
                            {assignment.course?.title}
                          </span>
                        </div>
                        {assignment.dueDate && (
                          <Badge
                            variant={
                              new Date(assignment.dueDate) < new Date()
                                ? "danger"
                                : "secondary"
                            }
                            className="text-xs"
                          >
                            {new Date(assignment.dueDate).toLocaleDateString()}
                          </Badge>
                        )}
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}

            {/* Doubts */}
            {searchResults.doubts.length > 0 && (
              <>
                <CommandGroup heading="Doubts">
                  {searchResults.doubts.map((doubt) => (
                    <CommandItem
                      className="min-h-9"
                      key={doubt.id}
                      onSelect={() =>
                        handleSelect(() =>
                          router.push(
                            `/doubts/${doubt.courseId}?doubtId=${doubt.id}`,
                          ),
                        )
                      }
                    >
                      <HelpCircleIcon className="size-4" />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">
                          {doubt.title}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground truncate text-xs">
                            by {doubt.user.name}
                          </span>
                          <Badge variant="secondary" className="text-xs">
                            {doubt._count.response} responses
                          </Badge>
                        </div>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}

            {/* Users (for instructors and mentors) */}
            {searchResults.users && searchResults.users.length > 0 && (
              <>
                <CommandGroup heading="Users">
                  {searchResults.users.map((u) => (
                    <CommandItem
                      className="min-h-9"
                      key={u.id}
                      onSelect={() =>
                        handleSelect(() => router.push(`/u/${u.username}`))
                      }
                    >
                      <UsersIcon className="size-4" />
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">{u.name}</span>
                          <span className="text-muted-foreground truncate text-xs">
                            @{u.username}
                          </span>
                        </div>
                        <Badge variant="outline" className="text-xs capitalize">
                          {u.role.toLowerCase()}
                        </Badge>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}

            {/* Schedule Events */}
            {searchResults.schedule.length > 0 && (
              <>
                <CommandGroup heading="Schedule">
                  {searchResults.schedule.map((event) => (
                    <CommandItem
                      className="min-h-9"
                      key={event.id}
                      onSelect={() =>
                        handleSelect(() =>
                          router.push(`/schedule?eventId=${event.id}`),
                        )
                      }
                    >
                      <CalendarIcon className="size-4" />
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">
                            {event.title}
                          </span>
                          <span className="text-muted-foreground truncate text-xs">
                            {new Date(event.startTime).toLocaleDateString()}
                          </span>
                        </div>
                        <Badge
                          variant={event.isPublished ? "success" : "muted"}
                          className="text-xs"
                        >
                          {event.isPublished ? "Published" : "Draft"}
                        </Badge>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}
          </>
        )}

        {/* Show content when categories are selected but no search query */}
        {!debouncedSearch &&
          selectedCategories.length > 0 &&
          !selectedCategories.includes("all") &&
          !creationMode && (
            <div className="px-6 py-8 text-center">
              <div className="text-foreground mb-1 text-sm font-medium">
                Searching only in{" "}
                {selectedCategories
                  .map((cat) => (cat === "users" ? "students" : cat))
                  .join(", ")}
                .
              </div>
              <div className="text-muted-foreground text-xs">
                Start typing to search, or change the filters above to look
                elsewhere.
              </div>
            </div>
          )}

        {/* Show courses when in creation mode */}
        {!debouncedSearch &&
          creationMode &&
          selectedCategories.includes("courses") && (
            <>
              {recentItems && recentItems.courses.length > 0 ? (
                <>
                  <CommandGroup
                    heading={`Select a course for the new ${creationMode === "class" ? "class" : "assignment"}`}
                  >
                    {recentItems.courses.map((course) => (
                      <CommandItem
                        className="min-h-9"
                        key={course.id}
                        onSelect={() => {
                          if (creationMode === "class") {
                            handleSelect(
                              () =>
                                router.push(
                                  `/courses/classes?id=${course.id}&modal=newClass`,
                                ),
                              false,
                            );
                          } else if (creationMode === "assignment") {
                            handleSelect(
                              () =>
                                router.push(
                                  `/courses/classes?id=${course.id}&modal=newAssignment`,
                                ),
                              false,
                            );
                          }
                        }}
                      >
                        <BookOpenIcon className="size-4" />
                        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                          <span>{course.title}</span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <Badge variant="secondary" className="text-xs">
                              {course._count?.classes || 0} classes
                            </Badge>
                            {user.role === "INSTRUCTOR" &&
                              course._count?.enrolledUsers > 0 && (
                                <Badge variant="outline" className="text-xs">
                                  {course._count.enrolledUsers} students
                                </Badge>
                              )}
                            {user.role === "MENTOR" &&
                              course._count?.mentees > 0 && (
                                <Badge variant="outline" className="text-xs">
                                  {course._count.mentees} mentees
                                </Badge>
                              )}
                          </div>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  <CommandSeparator />
                </>
              ) : (
                <div className="px-6 py-8 text-center">
                  <div className="text-foreground mb-1 text-sm font-medium">
                    {recentItems
                      ? `No courses available for creating ${creationMode === "class" ? "classes" : "assignments"}.`
                      : "Loading courses…"}
                  </div>
                  <div className="text-muted-foreground text-xs">
                    {recentItems
                      ? "You need to be enrolled in or have access to courses to create content."
                      : "Please wait while we fetch your courses."}
                  </div>
                </div>
              )}
            </>
          )}

        {!debouncedSearch &&
          (selectedCategories.includes("all") ||
            selectedCategories.length === 0) &&
          !creationMode && (
            <>
              {/* Quick Access Tab */}
              {activeTab === "quick" && (
                <>
                  {/* Quick Actions */}
                  {quickActions.length > 0 && (
                    <>
                      <CommandGroup heading="Quick actions">
                        {quickActions.map((action) => (
                          <CommandItem
                            className="min-h-9"
                            key={action.label}
                            onSelect={() =>
                              handleSelect(action.action, action.keepOpen)
                            }
                          >
                            <action.icon className="size-4" />
                            <span>{action.label}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                      <CommandSeparator />
                    </>
                  )}

                  {/* Recent Items */}
                  {recentItems && (
                    <>
                      {recentItems.courses.length > 0 && (
                        <>
                          <CommandGroup heading="Recent courses">
                            {recentItems.courses.map((course) => (
                              <CommandItem
                                className="min-h-9"
                                key={course.id}
                                onSelect={() => {
                                  if (creationMode === "class") {
                                    handleSelect(
                                      () =>
                                        router.push(
                                          `/courses/classes?id=${course.id}&modal=newClass`,
                                        ),
                                      false,
                                    );
                                  } else if (creationMode === "assignment") {
                                    handleSelect(
                                      () =>
                                        router.push(
                                          `/courses/classes?id=${course.id}&modal=newAssignment`,
                                        ),
                                      false,
                                    );
                                  } else {
                                    handleSelect(() =>
                                      router.push(
                                        `/courses/detail?id=${course.id}`,
                                      ),
                                    );
                                  }
                                }}
                              >
                                <BookOpenIcon className="size-4" />
                                <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                                  <span>{course.title}</span>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {creationMode && (
                                      <ChevronRightIcon className="size-4" />
                                    )}
                                    <Badge
                                      variant="secondary"
                                      className="text-xs"
                                    >
                                      {course._count?.classes || 0} classes
                                    </Badge>
                                    {user.role === "INSTRUCTOR" &&
                                      course._count?.enrolledUsers > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="text-xs"
                                        >
                                          {course._count.enrolledUsers} students
                                        </Badge>
                                      )}
                                    {user.role === "MENTOR" &&
                                      course._count?.mentees > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="text-xs"
                                        >
                                          {course._count.mentees} mentees
                                        </Badge>
                                      )}
                                    <ClockIcon className="size-3.5" />
                                  </div>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                          <CommandSeparator />
                        </>
                      )}

                      {recentItems.classes.length > 0 && (
                        <>
                          <CommandGroup heading="Recent classes">
                            {recentItems.classes.map((cls) => (
                              <CommandItem
                                className="min-h-9"
                                key={cls.id}
                                onSelect={() =>
                                  handleSelect(() =>
                                    router.push(
                                      `/courses/class?id=${cls.courseId}&classId=${cls.id}`,
                                    ),
                                  )
                                }
                              >
                                <VideoIcon className="size-4" />
                                <div className="flex min-w-0 flex-col">
                                  <span>{cls.title}</span>
                                  <span className="text-muted-foreground truncate text-xs">
                                    {cls.course?.title}
                                  </span>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                          <CommandSeparator />
                        </>
                      )}

                      {recentItems.assignments.length > 0 && (
                        <>
                          <CommandGroup heading="Recent assignments">
                            {recentItems.assignments.map((assignment) => (
                              <CommandItem
                                className="min-h-9"
                                key={assignment.id}
                                onSelect={() =>
                                  handleSelect(() =>
                                    router.push(
                                      `/assignments/detail?id=${assignment.id}`,
                                    ),
                                  )
                                }
                              >
                                <FileTextIcon className="size-4" />
                                <div className="flex min-w-0 flex-col">
                                  <span>{assignment.title}</span>
                                  <span className="text-muted-foreground truncate text-xs">
                                    {assignment.course?.title}
                                  </span>
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                          <CommandSeparator />
                        </>
                      )}
                    </>
                  )}

                  {/* Navigation */}
                  <CommandGroup heading="Navigation">
                    {navigationItems.map((item) => (
                      <CommandItem
                        className="min-h-9"
                        key={item.label}
                        onSelect={() => handleSelect(item.action)}
                      >
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {/* Browse Tab */}
              {activeTab === "browse" && (
                <>
                  <CommandGroup heading="Browse and filter">
                    {browseActions.map((action) => (
                      <CommandItem
                        className="min-h-9"
                        key={action.label}
                        onSelect={() =>
                          handleSelect(action.action, action.keepOpen)
                        }
                      >
                        <action.icon className="size-4" />
                        <span>{action.label}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>

                  {/* System Actions */}
                  {systemActions.length > 0 && (
                    <>
                      <CommandSeparator />
                      <CommandGroup heading="System">
                        {systemActions.map((action) => (
                          <CommandItem
                            className="min-h-9"
                            key={action.label}
                            onSelect={() => handleSelect(action.action)}
                          >
                            <action.icon className="size-4" />
                            <span>{action.label}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </>
                  )}
                </>
              )}
            </>
          )}
      </CommandList>

      <div className="text-muted-foreground hidden items-center gap-4 border-t px-3 py-2 text-xs sm:flex">
        <span className="flex items-center gap-1.5">
          <kbd className="bg-muted inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 font-sans text-[11px] font-medium">
            ↑
          </kbd>
          <kbd className="bg-muted inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 font-sans text-[11px] font-medium">
            ↓
          </kbd>
          Navigate
        </span>
        <span className="flex items-center gap-1.5">
          <kbd className="bg-muted inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 font-sans text-[11px] font-medium">
            ↵
          </kbd>
          Open
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <kbd className="bg-muted inline-flex h-5 min-w-5 items-center justify-center rounded border px-1 font-sans text-[11px] font-medium">
            Esc
          </kbd>
          Close
        </span>
      </div>
    </CommandDialog>
  );
}

interface CommandPaletteTriggerProps {
  onClick: () => void;
  className?: string;
}

export function CommandPaletteTrigger({
  onClick,
  className,
}: CommandPaletteTriggerProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-8 w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 text-sm transition-colors",
        className,
      )}
    >
      <SearchIcon className="size-4" />
      <span className="flex-1 text-left">Search…</span>
      <kbd className="bg-background text-muted-foreground pointer-events-none inline-flex h-5 items-center gap-0.5 rounded border px-1.5 font-mono text-[11px] font-medium select-none">
        <span>⌘</span>K
      </kbd>
    </button>
  );
}
