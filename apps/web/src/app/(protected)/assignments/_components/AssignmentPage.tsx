"use client";

import { isTRPCClientError } from "@trpc/client";
import day from "dayjs";
import * as React from "react";
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  Eye,
  Inbox,
  Loader2,
  MessageCircle,
  Pencil,
  RefreshCw,
  Search,
  Terminal,
  Trash2,
} from "lucide-react";
import Link from "next/link";

import ContentPreview from "@/components/ContentPreview";
import { UserLink } from "@/components/UserLink";
import { Pagination } from "@/components/table/Pagination";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { EmptyState } from "@tutly/ui/empty-state";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { PageHeader } from "@tutly/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@tutly/ui/table";
import { Textarea } from "@tutly/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@tutly/ui/tooltip";
import {
  CODESANDBOX_URL_EXAMPLE,
  isCodeSandboxHost,
  isValidCodeSandboxUrl,
} from "@tutly/utils/codesandbox";
import { useRouter, useSearchParams } from "next/navigation";
import NewAttachmentPage from "@/app/(protected)/courses/class/_components/NewAssignments";
import { api } from "@/trpc/react";
import { GitTemplateSection } from "./GitTemplateSection";
import { GitSubmissionSection } from "./GitSubmissionSection";
import { TestRunStatusBadge } from "./TestRunStatusBadge";
import { TestReportModal } from "./TestReportModal";
import { DeadlineLockedBanner } from "./DeadlineLockedBanner";
import { ScoreFormulaHint } from "./ScoreFormulaHint";

interface GitFsConfig {
  assignmentId?: string;
  submissionId?: string;
  type?: "TEMPLATE" | "SUBMISSION";
  branch?: string;
}

// todo: switch to vscode settings instead of prompting for assignmentId
// function buildGitFsWorkspace(config: GitFsConfig) {
//   const settings = {
//     "tutlyfs.assignmentId": config.assignmentId || "",
//     "tutlyfs.submissionId": config.submissionId || "",
//     "tutlyfs.type": config.type || "SUBMISSION",
//   };

//   return {
//     folders: [
//       {
//         uri: "tutlyfs:/",
//         name: `Git: ${config.type === "TEMPLATE" ? "Template" : "Submission"}`,
//       },
//     ],
//     settings,
//   };
// }

interface Props {
  currentUser: any;
  assignment: any;
  assignments: any;
  notSubmittedMentees: any;
  isCourseAdmin: boolean;
  username: string;
  mentors: string[];
  pagination: {
    currentPage: number;
    totalPages: number;
    pageSize: number;
  };
  isSandboxSubmissionEnabled: boolean;
}

export default function AssignmentPage({
  currentUser,
  assignment,
  assignments,
  notSubmittedMentees,
  isCourseAdmin = false,
  username,
  mentors,
  pagination,
  isSandboxSubmissionEnabled,
}: Props) {
  const haveAdminAccess =
    currentUser && (currentUser.role === "INSTRUCTOR" || isCourseAdmin);
  const isSandboxConfigured =
    isSandboxSubmissionEnabled && assignment.sandboxTemplate !== null;
  const router = useRouter();
  const searchParams = useSearchParams();

  const [searchQuery, setSearchQuery] = useState(
    () => searchParams.get("search") ?? "",
  );
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(searchTimer.current), []);
  const [nonSubmissions, setNonSubmissions] = useState<boolean>(false);
  const [modal, setModal] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [editingIndex, setEditingIndex] = useState(-1);
  const [editedScores, setEditedScores] = useState({
    other: 0,
  });
  const [feedback, setFeedback] = useState("");
  const [isEditClassDialogOpen, setIsEditClassDialogOpen] = useState(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);

  const addPointsMutation = api.points.addPoints.useMutation({
    onSuccess: () => {
      toast.success("Scores saved successfully");
      router.refresh();
    },
    onError: () => {
      toast.error("Failed to save scores");
    },
  });

  const addFeedbackMutation = api.submissions.addOverallFeedback.useMutation({
    onSuccess: () => {
      toast.success("Feedback saved successfully");
      router.refresh();
    },
    onError: () => {
      toast.error("Failed to save feedback");
    },
  });

  const deleteSubmissionMutation = api.submissions.deleteSubmission.useMutation(
    {
      onSuccess: () => {
        toast.success("Submission deleted successfully");
        router.refresh();
      },
      onError: () => {
        toast.error("Failed to delete submission");
      },
    },
  );

  const updateParams = (
    update: (params: URLSearchParams) => void,
    replace = false,
  ) => {
    const params = new URLSearchParams(window.location.search);
    update(params);
    const url = `?${params.toString()}`;
    if (replace) {
      window.history.replaceState(null, "", url);
    } else {
      window.history.pushState(null, "", url);
    }
  };

  const handlePageChange = (page: number) => {
    updateParams((params) => params.set("page", page.toString()));
  };

  const handlePageSizeChange = (size: number) => {
    updateParams((params) => {
      params.set("limit", size.toString());
      params.set("page", "1");
    });
  };

  const handleSearch = (value: string) => {
    setSearchQuery(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      updateParams((params) => {
        if (value) {
          params.set("search", value);
        } else {
          params.delete("search");
        }
        params.set("page", "1");
      }, true);
    }, 300);
  };

  const handleWhatsAppClick = (phone: string) => {
    setPhoneNumber(phone);
    setModal(true);
  };

  const handleSend = (message: string) => {
    window.open(
      `https://web.whatsapp.com/send?phone=${phoneNumber}&text=${message}&app_absent=0`,
      "_blank",
    );
    setModal(false);
  };

  const handleFeedback = async (submissionId: string) => {
    if (!feedback) return;
    await addFeedbackMutation.mutateAsync({
      submissionId,
      feedback,
    });
  };

  const handleEdit = (index: number, submissionId: string) => {
    setEditingIndex(index);
    const submission = assignments.find((x: any) => x.id === submissionId);

    const getScore = (category: string) => {
      return (
        submission?.points.find((point: any) => point.category === category)
          ?.score || 0
      );
    };

    setEditedScores({
      other: getScore("OTHER"),
    });
  };

  const handleSave = async (index: number) => {
    const marks = Object.entries(editedScores)
      .filter(([_, score]) => score > 0)
      .map(([category, score]) => ({
        category: category.toUpperCase(),
        score,
      }));

    await addPointsMutation.mutateAsync({
      submissionId: assignments[index].id,
      marks,
    });

    if (feedback) {
      await handleFeedback(assignments[index].id);
    }

    setEditingIndex(-1);
    setFeedback("");
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this submission?")) return;
    await deleteSubmissionMutation.mutateAsync({ submissionId: id });
  };

  const handleMentorChange = (value: string) => {
    updateParams((params) => {
      if (value === "all") {
        params.delete("mentor");
      } else {
        params.set("mentor", value);
      }
      params.set("page", "1");
    });
  };

  const selectedMentor = searchParams.get("mentor") || "all";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={
          <Link
            href={
              currentUser?.role === "STUDENT"
                ? "/assignments"
                : "/tutor/assignments"
            }
            className="hover:text-foreground inline-flex items-center gap-1 transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Assignments
          </Link>
        }
        title={assignment?.title}
        actions={
          haveAdminAccess ? (
            <>
              {assignment.submissionMode === "SANDBOX" && (
                <Button asChild variant="outline">
                  <Link
                    href={`/playgrounds/sandbox?assignmentId=${assignment.id}&editTemplate=true`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {isSandboxConfigured
                      ? "Update sandbox"
                      : "Configure sandbox"}
                  </Link>
                </Button>
              )}
              <Dialog
                open={isEditClassDialogOpen}
                onOpenChange={setIsEditClassDialogOpen}
              >
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Pencil />
                    Edit
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-4xl">
                  <DialogHeader>
                    <DialogTitle>Edit assignment</DialogTitle>
                    <DialogDescription>
                      Modify the assignment details.
                    </DialogDescription>
                  </DialogHeader>
                  {assignment && (
                    <NewAttachmentPage
                      classes={assignment.course?.classes ?? []}
                      courseId={assignment.courseId ?? ""}
                      classId={assignment.classId ?? ""}
                      isEditing={true}
                      attachment={assignment}
                      onCancel={() => setIsEditClassDialogOpen(false)}
                      onComplete={() => {
                        setIsEditClassDialogOpen(false);
                        router.refresh();
                      }}
                    />
                  )}
                </DialogContent>
              </Dialog>
            </>
          ) : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-1.5 pt-2">
          {assignment?.class?.course?.title && (
            <Badge variant="muted">{assignment.class.course.title}</Badge>
          )}
          {assignment?.class?.course && (
            <Badge variant="outline" asChild>
              <Link
                href={`/courses/class?id=${assignment.class.course.id}&classId=${assignment.class.id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink />
                {assignment.class.title || "Open class"}
              </Link>
            </Badge>
          )}
          {assignment?.dueDate != null && (
            <Badge
              variant={
                new Date(assignment?.dueDate) > new Date()
                  ? "success"
                  : "danger"
              }
              className="tabular-nums"
            >
              <CalendarDays />
              Due {assignment?.dueDate.toISOString().split("T")[0]}
            </Badge>
          )}
          <Badge variant="muted" className="tabular-nums">
            Max responses · {assignment?.maxSubmissions}
          </Badge>
        </div>
      </PageHeader>

      <Card className="flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="text-foreground text-base font-semibold">Details</h2>
        <ContentPreview
          className="text-sm"
          content={assignment?.details || "No details given to show"}
          jsonContent={assignment?.detailsJson}
        />
        {assignment?.link && (
          <Link
            target="_blank"
            href={`${assignment?.link}`}
            className="text-primary inline-flex items-start gap-1.5 text-sm font-medium break-all underline-offset-4 hover:underline"
          >
            <ExternalLink className="mt-0.5 size-4 shrink-0" />
            {assignment?.link}
          </Link>
        )}
        {haveAdminAccess && assignment.submissionMode === "GIT" && (
          <GitTemplateSection assignment={assignment} />
        )}
      </Card>

      {currentUser?.role === "STUDENT" ? (
        <StudentAssignmentSubmission
          courseId={assignment.courseId}
          assignment={assignment}
          isSandboxConfigured={isSandboxConfigured}
          setIsVideoModalOpen={setIsVideoModalOpen}
        />
      ) : (
        <AdminAssignmentTable
          assignmentId={assignment.id}
          assignments={assignments}
          notSubmittedMentees={notSubmittedMentees}
          currentUser={currentUser}
          username={username}
          assignment={assignment}
          mentors={mentors}
          searchQuery={searchQuery}
          onSearch={handleSearch}
          editingIndex={editingIndex}
          editedScores={editedScores}
          setEditedScores={setEditedScores}
          feedback={feedback}
          setFeedback={setFeedback}
          onEdit={handleEdit}
          onSave={handleSave}
          onDelete={handleDelete}
          onWhatsAppClick={handleWhatsAppClick}
          onMentorChange={handleMentorChange}
          selectedMentor={selectedMentor}
          nonSubmissions={nonSubmissions}
          setNonSubmissions={setNonSubmissions}
          modal={modal}
          setModal={setModal}
          onSend={handleSend}
          isSandboxConfigured={isSandboxConfigured}
        />
      )}

      <Pagination
        currentPage={pagination.currentPage}
        totalPages={pagination.totalPages}
        pageSize={pagination.pageSize}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
      />

      <Dialog open={isVideoModalOpen} onOpenChange={setIsVideoModalOpen}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Assignment submission demo</DialogTitle>
          </DialogHeader>
          <div className="aspect-video w-full">
            <iframe
              width="100%"
              height="100%"
              src="https://www.youtube.com/embed/KImR86tLwx4"
              title="Assignment Demo"
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="rounded-lg"
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const StudentAssignmentSubmission = ({
  assignment,
  courseId,
  isSandboxConfigured,
  setIsVideoModalOpen,
}: {
  assignment: any;
  courseId: string;
  isSandboxConfigured: boolean;
  setIsVideoModalOpen: (open: boolean) => void;
}) => {
  const [externalLink, setExternalLink] = useState("");
  const router = useRouter();
  const submitExternalLinkMutation =
    api.submissions.submitExternalLink.useMutation({
      onSuccess: () => {
        toast.success("Assignment submitted successfully");
        router.refresh();
      },
      onError: (error) => {
        toast.error(`Error: ${error.message}`);
      },
    });

  // Shape check only; codesandbox.io has no CORS headers, so the browser cannot
  // verify reachability.
  const validateCodeSandboxLink = (url: string): boolean => {
    if (isValidCodeSandboxUrl(url)) return true;
    toast.error(
      `Invalid CodeSandbox URL. Copy the project link, for example ${CODESANDBOX_URL_EXAMPLE}`,
    );
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (assignment.maxSubmissions <= assignment.submissions.length) {
      toast.error("Maximum submissions reached");
      return;
    }

    let isCodeSandboxLink = false;
    try {
      isCodeSandboxLink = isCodeSandboxHost(new URL(externalLink).hostname);
    } catch {
      isCodeSandboxLink = false;
    }

    if (isCodeSandboxLink && !validateCodeSandboxLink(externalLink)) {
      return;
    }

    try {
      await submitExternalLinkMutation.mutateAsync({
        assignmentId: assignment.id,
        externalLink,
        maxSubmissions: assignment.maxSubmissions,
        courseId,
      });
      setExternalLink("");
    } catch {
      // onError already surfaces the message.
    }
  };

  const isMaxSubmissionsReached =
    assignment?.maxSubmissions <= assignment.submissions.length;
  const isPlaygroundSubmission = assignment.submissionMode === "HTML_CSS_JS";

  const isExternalLinkSubmission =
    assignment.submissionMode === "EXTERNAL_LINK";

  const isGitSubmission = assignment.submissionMode === "GIT";
  const isWorkspaceSubmission = assignment.submissionMode === "WORKSPACE";

  return (
    <>
      <Card className="flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="text-foreground text-base font-semibold">
          Your submission
        </h2>
        {isMaxSubmissionsReached ? (
          <div className="bg-muted text-muted-foreground rounded-lg px-4 py-3 text-sm">
            No more responses are accepted.
          </div>
        ) : isPlaygroundSubmission ? (
          <div>
            <Button asChild>
              <Link
                href={`/playgrounds/html-css-js?assignmentId=${assignment.id}`}
                target="_blank"
              >
                {assignment?.submissions.length === 0
                  ? "Submit through playground"
                  : "Submit another response"}
              </Link>
            </Button>
          </div>
        ) : isWorkspaceSubmission ? (
          <WorkspaceSubmissionSection assignment={assignment} />
        ) : isGitSubmission ? (
          <GitSubmissionSection assignment={assignment} />
        ) : isExternalLinkSubmission ? (
          <Dialog>
            <DialogTrigger asChild>
              <Button className="self-start">
                {assignment?.submissions.length === 0
                  ? "Submit external link"
                  : "Submit another response"}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Add external link</DialogTitle>
                <DialogDescription>
                  Submit your assignment using a CodeSandbox link.{" "}
                  <Button
                    variant="link"
                    className="h-auto p-0"
                    onClick={() => setIsVideoModalOpen(true)}
                  >
                    View demo
                  </Button>
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="externalLink">Link</Label>
                  <Input
                    id="externalLink"
                    value={externalLink}
                    onChange={(e) => setExternalLink(e.target.value)}
                    placeholder="https://codesandbox.io/p/sandbox/..."
                  />
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </DialogClose>
                  <Button
                    type="submit"
                    disabled={
                      submitExternalLinkMutation.isPending ||
                      !externalLink.trim()
                    }
                    className="min-w-32"
                  >
                    {submitExternalLinkMutation.isPending ? (
                      <>
                        <Loader2 className="animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      "Submit assignment"
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : isSandboxConfigured ? (
          <div>
            <Button asChild>
              <Link
                href={`/playgrounds/sandbox?assignmentId=${assignment.id}`}
                target="_blank"
              >
                {assignment?.submissions.length === 0
                  ? "Submit through playground"
                  : "Submit another response"}
              </Link>
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            No submission method available.
          </p>
        )}
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="text-foreground text-base font-semibold">Submissions</h2>
        <DeadlineLockedBanner dueDate={assignment?.dueDate} />

        <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
          {assignment?.submissions.length === 0 ? (
            <EmptyState
              icon={<Inbox />}
              title="No submissions yet"
              description="Your responses will appear here once you submit."
            />
          ) : (
            <Table>
              <TableHeader className="bg-muted">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Submission</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead>Tests</TableHead>
                  <TableHead>Feedback</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignment?.submissions.map(
                  (submission: any, index: number) => {
                    const submissionUrl = isPlaygroundSubmission
                      ? `/playgrounds/html-css-js?submissionId=${submission.id}`
                      : isExternalLinkSubmission
                        ? submission.submissionLink
                        : isWorkspaceSubmission
                          ? `/assignments/evaluate?id=${assignment.id}&submissionId=${submission.id}`
                          : isSandboxConfigured
                            ? `/playgrounds/sandbox?submissionId=${submission.id}`
                            : submission.submissionLink;

                    return (
                      <TableRow key={index}>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {index + 1}
                        </TableCell>
                        <TableCell>
                          {submissionUrl ? (
                            <Button variant="link" asChild className="px-0">
                              <Link href={submissionUrl} target="_blank">
                                View
                              </Link>
                            </Button>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {submission.submissionDate
                            .toISOString()
                            .split("T")[0] || "NA"}
                        </TableCell>
                        <TableCell>
                          <TestRunStatusBadge
                            submissionId={submission.id}
                            initialRun={submission.testRuns?.[0]}
                          />
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          {submission.overallFeedback || (
                            <span className="text-muted-foreground">NA</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  },
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </section>
    </>
  );
};

const WorkspaceSubmissionSection = ({ assignment }: { assignment: any }) => {
  const [isOpening, setIsOpening] = useState(false);
  const startWorkspace = api.submissions.startWorkspace.useMutation();

  const openWorkspace = async () => {
    setIsOpening(true);
    try {
      const started = await startWorkspace.mutateAsync({
        assignmentId: assignment.id,
        provider: "LOCAL",
      });
      const query = new URLSearchParams({
        assignmentId: assignment.id,
      });
      if (started.workspaceToken) {
        query.set("workspaceToken", started.workspaceToken);
      }

      const response = await fetch(`/api/config?${query.toString()}`);
      const data = await response.json();
      if (!response.ok || !data.config) {
        toast.error(data.error ?? "Failed to create VS Code config");
        return;
      }

      window.open(
        `/vscode?config=${encodeURIComponent(data.config)}`,
        "_blank",
      );
    } catch (error) {
      // tRPC failures already toast via the global mutation handler.
      if (!isTRPCClientError(error)) toast.error("Failed to open workspace");
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <div className="text-foreground text-sm font-semibold">
          Workspace assignment
        </div>
        <div className="text-muted-foreground text-sm">
          Local or SSH execution, visible tests, previews, autosave, and final
          submission.
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            navigator.clipboard.writeText(
              `npx tutly assignment ${assignment.id}`,
            )
          }
        >
          Copy CLI setup
        </Button>
        <Button type="button" onClick={openWorkspace} disabled={isOpening}>
          <Terminal />
          {isOpening ? "Opening..." : "Open VS Code"}
        </Button>
      </div>
    </div>
  );
};

function FeedbackCell({ value }: { value?: string | null }) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [isTruncated, setIsTruncated] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setIsTruncated(el.scrollHeight - el.clientHeight > 1);
    check();
    const obs = new ResizeObserver(check);
    obs.observe(el);
    return () => obs.disconnect();
  }, [value]);

  if (!value) return <span className="text-muted-foreground text-sm">NA</span>;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          ref={ref}
          className={`line-clamp-3 max-w-56 min-w-32 text-sm leading-snug whitespace-pre-wrap ${
            isTruncated ? "cursor-help" : ""
          }`}
        >
          {value}
        </div>
      </TooltipTrigger>
      {isTruncated && (
        <TooltipContent
          side="top"
          className="max-w-sm text-xs whitespace-pre-wrap"
        >
          {value}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

type Scores = {
  other: number;
};

type AdminTableProps = {
  assignmentId: string;
  assignments: any[];
  notSubmittedMentees: any[];
  currentUser: any;
  username: string;
  assignment: any;
  mentors: string[];
  searchQuery: string;
  onSearch: (value: string) => void;
  editingIndex: number;
  editedScores: Scores;
  setEditedScores: (scores: Scores) => void;
  feedback: string;
  setFeedback: (feedback: string) => void;
  onEdit: (index: number, submissionId: string) => void;
  onSave: (index: number) => void;
  onDelete: (id: string) => void;
  onWhatsAppClick: (phone: string) => void;
  onMentorChange: (value: string) => void;
  selectedMentor: string;
  nonSubmissions: boolean;
  setNonSubmissions: (value: boolean) => void;
  modal: boolean;
  setModal: (value: boolean) => void;
  onSend: (message: string) => void;
  isSandboxConfigured: boolean;
};

const AdminAssignmentTable = ({
  assignmentId,
  assignments,
  notSubmittedMentees,
  currentUser,
  username,
  assignment,
  mentors,
  searchQuery,
  onSearch,
  editingIndex,
  editedScores,
  setEditedScores,
  feedback,
  setFeedback,
  onEdit,
  onSave,
  onDelete,
  onWhatsAppClick,
  onMentorChange,
  selectedMentor,
  nonSubmissions,
  setNonSubmissions,
  modal,
  setModal,
  onSend,
  isSandboxConfigured,
}: AdminTableProps) => {
  const router = useRouter();
  const [reportSubmissionId, setReportSubmissionId] = useState<string | null>(
    null,
  );
  const canRerun = currentUser?.role === "INSTRUCTOR";
  const rerunMutation = api.testRuns.enqueueOfficial.useMutation({
    onSuccess: () => toast.success("Rerun queued"),
    onError: (err) => toast.error(err.message ?? "Failed to queue rerun"),
  });
  const rerunAllMutation = api.testRuns.rerunAllForAssignment.useMutation({
    onSuccess: (res) => toast.success(`Queued ${res.count} runs`),
    onError: (err) => toast.error(err.message ?? "Failed to queue reruns"),
  });

  const messages = [
    "Hi, how are you?",
    "Complete your assignments on time !!",
    "Make sure to review the recorded lectures for better understanding",
    "Good Work in web development,Keep Going",
    "Don't forget to participate actively in class discussions!",
    "Ask questions if you need clarification; we're here to help!",
    "Maintain proper attendance,your attendance was poor",
  ];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-foreground mr-1 text-base font-semibold">
            Submissions
          </h2>
          <Select value={selectedMentor} onValueChange={onMentorChange}>
            <SelectTrigger size="sm" className="w-40" aria-label="Mentor">
              <SelectValue placeholder="All mentors" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All mentors</SelectItem>
              {mentors.map((mentor) => (
                <SelectItem key={mentor} value={mentor}>
                  {mentor}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            onClick={() => setNonSubmissions(!nonSubmissions)}
            variant={nonSubmissions ? "default" : "outline"}
            size="sm"
            aria-pressed={nonSubmissions}
            className="rounded-full"
          >
            Not submitted
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-40 flex-1 lg:flex-none">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              className="w-full pl-9 lg:w-56"
              placeholder="Search username"
              aria-label="Search username"
              value={searchQuery}
              onChange={(e) => onSearch(e.target.value)}
            />
          </div>
          {canRerun && (
            <Button
              onClick={() => {
                if (
                  confirm(
                    "Re-run tests for every submission to this assignment? This may take a while.",
                  )
                ) {
                  rerunAllMutation.mutate({ assignmentId });
                }
              }}
              size="sm"
              variant="outline"
              disabled={rerunAllMutation.isPending}
            >
              <RefreshCw
                className={rerunAllMutation.isPending ? "animate-spin" : ""}
              />
              Rerun all
            </Button>
          )}
          <Button
            onClick={() => {
              if (username) {
                router.push(
                  `/assignments/evaluate?id=${assignmentId}&username=${username}`,
                );
              } else {
                router.push(`/assignments/evaluate?id=${assignmentId}`);
              }
            }}
            size="sm"
          >
            Evaluate
          </Button>
        </div>
      </div>

      <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
        {nonSubmissions ? (
          <Table>
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-12">#</TableHead>
                <TableHead>Username</TableHead>
                <TableHead>Mentor</TableHead>
                <TableHead className="text-center">Notify</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(notSubmittedMentees?.length ?? 0) === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={4}
                    className="text-muted-foreground py-10 text-center text-sm"
                  >
                    Everyone has submitted.
                  </TableCell>
                </TableRow>
              )}
              {notSubmittedMentees?.map((user: any, index: any) => (
                <TableRow key={index}>
                  <TableCell className="text-muted-foreground tabular-nums">
                    {index + 1}
                  </TableCell>
                  <TableCell>
                    <UserLink
                      username={user.username}
                      className="text-primary font-medium underline-offset-4 hover:underline"
                    >
                      {user.username}
                    </UserLink>
                  </TableCell>
                  <TableCell>
                    {user.mentorUsername ? (
                      <UserLink
                        username={user.mentorUsername}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {user.mentorUsername}
                      </UserLink>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Send a WhatsApp message"
                      onClick={() => onWhatsAppClick("9160804126")}
                    >
                      <MessageCircle />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Table>
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-12">#</TableHead>
                <TableHead className="bg-muted sticky left-0 z-10">
                  Username
                </TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead>Score (/10)</TableHead>
                <TableHead>Tests</TableHead>
                <TableHead>
                  <span className="inline-flex items-center">
                    Total
                    <ScoreFormulaHint />
                  </span>
                </TableHead>
                <TableHead>Feedback</TableHead>
                {currentUser.role !== "STUDENT" && (
                  <>
                    <TableHead>Actions</TableHead>
                    <TableHead>Evaluate</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(assignments?.length ?? 0) === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={currentUser.role !== "STUDENT" ? 9 : 7}
                    className="text-muted-foreground py-10 text-center text-sm"
                  >
                    No submissions found.
                  </TableCell>
                </TableRow>
              )}
              {assignments?.map((submission: any, index: any) => {
                const oValue = submission.points.find(
                  (point: any) => point.category === "OTHER",
                );
                const testValue = submission.points.find(
                  (point: any) => point.category === "TESTS",
                );

                const totalScore = [oValue, testValue].reduce(
                  (acc, currentValue) => {
                    return acc + (currentValue ? currentValue.score : 0);
                  },
                  0,
                );
                const viewHref =
                  assignment.submissionMode === "WORKSPACE"
                    ? `/assignments/evaluate?id=${assignmentId}&submissionId=${submission.id}`
                    : assignment.submissionMode === "HTML_CSS_JS" ||
                        isSandboxConfigured
                      ? `/playgrounds/sandbox?submissionId=${submission.id}`
                      : submission.submissionLink;

                return (
                  <TableRow key={index}>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {index + 1}
                    </TableCell>
                    <TableCell className="bg-card sticky left-0 z-10">
                      <UserLink
                        username={submission.enrolledUser.username}
                        className="text-primary font-medium underline-offset-4 hover:underline"
                      >
                        {submission.enrolledUser.username}
                      </UserLink>
                      {submission.enrolledUser.mentorUsername && (
                        <div className="text-muted-foreground text-xs">
                          <UserLink
                            username={submission.enrolledUser.mentorUsername}
                            className="hover:text-primary"
                          >
                            {submission.enrolledUser.mentorUsername}
                          </UserLink>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {day(submission.submissionDate).format(
                        "DD MMM YYYY, hh:mm:ss A",
                      )}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {editingIndex === index ? (
                        <Input
                          type="number"
                          value={editedScores.other}
                          onChange={(e) => {
                            const newScore = parseInt(e.target.value);
                            if (
                              !isNaN(newScore) &&
                              newScore >= 0 &&
                              newScore <= 10
                            ) {
                              setEditedScores({
                                ...editedScores,
                                other: newScore,
                              });
                            }
                          }}
                          min={0}
                          max={10}
                          aria-label="Score out of 10"
                          className="w-20 font-mono tabular-nums"
                        />
                      ) : (
                        oValue?.score || "NA"
                      )}
                    </TableCell>
                    <TableCell>
                      <TestRunStatusBadge
                        submissionId={submission.id}
                        initialRun={submission.testRuns?.[0]}
                      />
                    </TableCell>
                    <TableCell className="font-mono font-semibold tabular-nums">
                      {oValue?.score || testValue?.score ? totalScore : "NA"}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {editingIndex === index ? (
                        <Textarea
                          value={feedback}
                          defaultValue={submission.overallFeedback}
                          onChange={(e) => {
                            setFeedback(e.target.value);
                          }}
                          aria-label="Feedback"
                          className="min-h-20 w-full min-w-48"
                        />
                      ) : (
                        <FeedbackCell value={submission.overallFeedback} />
                      )}
                    </TableCell>
                    {currentUser.role !== "STUDENT" && (
                      <>
                        <TableCell>
                          {editingIndex === index ? (
                            <div className="flex items-center gap-2">
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => {
                                  void onSave(index);
                                }}
                              >
                                Save
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onEdit(-1, "")}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="icon" asChild>
                                <Link
                                  href={viewHref ?? "#"}
                                  target="_blank"
                                  aria-label="View submission"
                                  title="View submission"
                                >
                                  <Eye />
                                </Link>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() =>
                                  setReportSubmissionId(submission.id)
                                }
                                aria-label="View test report"
                                title="View test report"
                              >
                                <Terminal />
                              </Button>
                              {canRerun && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    rerunMutation.mutate({
                                      submissionId: submission.id,
                                    })
                                  }
                                  disabled={rerunMutation.isPending}
                                  aria-label="Rerun tests"
                                  title="Rerun tests"
                                >
                                  <RefreshCw
                                    className={
                                      rerunMutation.isPending
                                        ? "animate-spin"
                                        : ""
                                    }
                                  />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Edit score and feedback"
                                title="Edit score and feedback"
                                onClick={() => {
                                  onEdit(index, submission.id);
                                }}
                              >
                                <Pencil />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Delete submission"
                                title="Delete submission"
                                className="text-destructive hover:bg-destructive/12 hover:text-destructive"
                                onClick={() => onDelete(submission.id)}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button variant="link" asChild className="px-0">
                            <Link
                              href={`/assignments/evaluate?id=${assignmentId}&submissionId=${submission.id}`}
                            >
                              Evaluate
                            </Link>
                          </Button>
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      <TestReportModal
        submissionId={reportSubmissionId}
        open={Boolean(reportSubmissionId)}
        onOpenChange={(open) => {
          if (!open) setReportSubmissionId(null);
        }}
      />

      {modal && (
        <Dialog open={modal} onOpenChange={setModal}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Select a message to send</DialogTitle>
              <DialogDescription>
                The message opens in WhatsApp Web, ready to send.
              </DialogDescription>
            </DialogHeader>
            <div className="divide-border flex max-h-[60vh] flex-col divide-y overflow-y-auto">
              {messages.map((msg, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-4 py-2"
                >
                  <p className="text-foreground text-sm">{msg}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onSend(msg)}
                  >
                    Send
                  </Button>
                </div>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
};
