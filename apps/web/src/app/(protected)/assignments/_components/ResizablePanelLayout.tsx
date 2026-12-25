"use client";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@tutly/ui/resizable";

import PageLoader from "@/components/loader/PageLoader";

import PlaygroundPage from "./PlaygroundPage";
import { SubmissionList } from "./submissionList";

interface ResizablePanelLayoutProps {
  assignmentId: string;
  assignment: any;
  submissionId?: string;
  username?: string;
  submission: any;
  isLoading?: boolean;
  submissionMode: any;
}

const ResizablePanelLayout = ({
  assignmentId,
  assignment,
  submissionId,
  username,
  submission,
  isLoading,
  submissionMode,
}: ResizablePanelLayoutProps) => {
  return (
    <ResizablePanelGroup direction="horizontal" className="h-full w-full">
      <ResizablePanel defaultSize={15}>
        <SubmissionList
          assignmentId={assignmentId}
          maxSubmissions={assignment?.maxSubmissions}
          submissionId={submissionId}
          username={username}
        />
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={85}>
        {isLoading ? (
          <PageLoader />
        ) : (
          <PlaygroundPage
            submission={submission}
            submissionMode={submissionMode}
            assignment={assignment}
            showActions
          />
        )}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
};

export default ResizablePanelLayout;
