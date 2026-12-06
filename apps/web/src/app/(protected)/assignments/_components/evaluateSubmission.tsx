"use client";

import { useState } from "react";
import { toast } from "sonner";

import { UserLink } from "@/components/UserLink";
import { useRouter } from "next/navigation";

import day from "@tutly/utils/dayjs";
import { api } from "@/trpc/react";

import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Textarea } from "@tutly/ui/textarea";

import { ScoreFormulaHint } from "./ScoreFormulaHint";

const EvaluateSubmission = ({
  submission,
  showActions,
}: {
  submission: any;
  showActions: boolean;
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedScores, setEditedScores] = useState({
    other: 0,
  });
  const [feedback, setFeedback] = useState<string | null>(
    submission.overallFeedback || null,
  );
  const router = useRouter();

  const oValue = submission.points.find(
    (point: any) => point.category === "OTHER",
  );
  const testValue = submission.points.find(
    (point: any) => point.category === "TESTS",
  );

  const totalScore = [oValue, testValue].reduce((acc, currentValue) => {
    return acc + (currentValue ? currentValue.score : 0);
  }, 0);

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
  const updateReviewMutation = api.reviews.updateReview.useMutation({
    onSuccess: () => {
      toast.success("Review updated");
      router.refresh();
    },
    onError: () => {
      toast.error("Failed to update review");
    },
  });

  const handleFeedback = async (submissionId: string) => {
    try {
      if (!feedback) return;
      await addFeedbackMutation.mutateAsync({
        submissionId,
        feedback,
      });
    } catch (e: any) {
      toast.error("Failed to save feedback");
    }
  };

  const handleEdit = () => {
    setIsEditing(true);
    const oValue = submission?.points.find(
      (point: any) => point.category === "OTHER",
    );
    setEditedScores({
      other: oValue ? oValue.score : 0,
    });
  };

  const handleSave = async () => {
    try {
      const marks = Object.entries(editedScores)
        .filter(([_, score]) => score > 0)
        .map(([category, score]) => ({
          category: category.toUpperCase(),
          score,
        }));

      await addPointsMutation.mutateAsync({
        submissionId: submission.id,
        marks,
      });

      if (feedback) {
        await handleFeedback(submission.id);
      }

      setIsEditing(false);
    } catch (e: any) {
      toast.error("Failed to save scores");
    }
  };

  const handleDelete = async () => {
    const response = confirm(
      "Are you sure you want to delete this submission?",
    );
    if (!response) return;

    try {
      await deleteSubmissionMutation.mutateAsync({
        submissionId: submission.id,
      });
    } catch (e: any) {
      toast.error("Failed to delete submission");
    }
  };

  const handleMarkReviewed = async () => {
    await updateReviewMutation.mutateAsync({
      submissionId: submission.id,
      status: "REVIEWED",
      feedback: feedback ?? undefined,
      applyManualOverride: false,
    });
  };

  return (
    <div className="bg-card overflow-x-auto rounded-xl border shadow-xs">
      <table className="text-foreground w-full border-collapse text-center text-sm">
        <thead className="bg-muted text-muted-foreground sticky top-0 z-20 border-b">
          <tr>
            <th
              scope="col"
              className="bg-muted text-muted-foreground sticky left-0 z-10 px-3 py-2.5 text-xs font-medium whitespace-nowrap"
            >
              Username
            </th>
            <th
              scope="col"
              className="text-muted-foreground px-3 py-2.5 text-xs font-medium whitespace-nowrap"
            >
              Name
            </th>
            <th
              scope="col"
              className="text-muted-foreground px-3 py-2.5 text-xs font-medium whitespace-nowrap"
            >
              Submitted
            </th>
            <th
              scope="col"
              className="text-muted-foreground px-3 py-2.5 text-xs font-medium whitespace-nowrap"
            >
              Score (/10)
            </th>
            <th
              scope="col"
              className="text-muted-foreground px-3 py-2.5 text-xs font-medium whitespace-nowrap"
            >
              Test cases
            </th>
            <th
              scope="col"
              className="text-muted-foreground px-3 py-2.5 text-xs font-medium whitespace-nowrap"
            >
              <span className="inline-flex items-center">
                Total
                <ScoreFormulaHint />
              </span>
            </th>
            <th
              scope="col"
              className="text-muted-foreground px-3 py-2.5 text-xs font-medium whitespace-nowrap"
            >
              Feedback
            </th>
            {showActions && (
              <th
                scope="col"
                className="text-muted-foreground px-3 py-2.5 text-xs font-medium whitespace-nowrap"
              >
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-border divide-y text-sm">
          {
            <tr>
              <td className="bg-card sticky left-0 z-10 px-3 py-2.5 font-medium">
                <UserLink
                  username={submission.enrolledUser.username}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {submission.enrolledUser.username}
                </UserLink>
              </td>
              <td className="px-3 py-2.5 whitespace-nowrap">
                <UserLink username={submission.enrolledUser.username}>
                  {submission.enrolledUser.user.name}
                </UserLink>
              </td>
              <td className="text-muted-foreground px-3 py-2.5 whitespace-nowrap tabular-nums">
                {day(submission.submissionDate).format(
                  "DD MMM YYYY hh:mm:ss A",
                )}
              </td>
              <td className="px-3 py-2.5 font-mono whitespace-nowrap tabular-nums">
                {isEditing ? (
                  <Input
                    type="number"
                    value={editedScores.other}
                    onChange={(e) => {
                      const newScore = parseInt(e.target.value);
                      if (!isNaN(newScore) && newScore >= 0 && newScore <= 10) {
                        setEditedScores((prevScores) => ({
                          ...prevScores,
                          other: newScore,
                        }));
                      }
                    }}
                    min={0}
                    max={10}
                    aria-label="Score out of 10"
                    className="mx-auto h-9 w-20 text-center font-mono tabular-nums"
                  />
                ) : (
                  oValue?.score || "NA"
                )}
              </td>
              <td className="text-muted-foreground px-3 py-2.5 font-mono whitespace-nowrap tabular-nums">
                {testValue
                  ? `${testValue.score}${testValue.maxScore ? `/${testValue.maxScore}` : ""}`
                  : (submission.testRuns?.[0]?.status ?? "NA")}
              </td>
              <td className="px-3 py-2.5 font-mono font-semibold whitespace-nowrap tabular-nums">
                {oValue?.score || testValue?.score ? totalScore : "NA"}
              </td>
              <td className="px-3 py-2.5">
                {isEditing ? (
                  <Textarea
                    value={feedback || ""}
                    onChange={(e) => {
                      setFeedback(e.target.value);
                    }}
                    aria-label="Feedback"
                    className="min-h-9 min-w-48 text-start"
                  />
                ) : (
                  submission.overallFeedback || "NA"
                )}
              </td>
              {showActions && (
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {isEditing ? (
                    <div className="flex items-center justify-center gap-2">
                      <Button size="sm" onClick={handleSave}>
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setIsEditing(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2">
                      <Button size="sm" variant="outline" onClick={handleEdit}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={handleDelete}
                      >
                        Delete
                      </Button>
                      <Button size="sm" onClick={handleMarkReviewed}>
                        Mark reviewed
                      </Button>
                    </div>
                  )}
                </td>
              )}
            </tr>
          }
        </tbody>
      </table>
    </div>
  );
};

export default EvaluateSubmission;
