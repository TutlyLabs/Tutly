"use client";

import { Suspense, useState } from "react";

import Playground from "../_components/Playground";
import FolderUpload from "./FileUpload";
import { PageHeader } from "@tutly/ui/page-header";
import { Skeleton } from "@tutly/ui/skeleton";

const ReactPlayground = ({ currentUser }: { currentUser: any }) => {
  const [filesObj, setFilesObj] = useState<Record<string, string> | undefined>(
    undefined,
  );

  return (
    <>
      {!filesObj ? (
        <div className="flex flex-col gap-6">
          <PageHeader
            title="React playground"
            description="Upload a React project folder to open it in the editor."
          />
          <FolderUpload setFilesObj={setFilesObj} />
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="space-y-6">
              <div className="space-y-4">
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-4 w-96" />
              </div>
              <div className="space-y-4">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </div>
          }
        >
          <Playground
            initialFiles={filesObj}
            template="react"
            currentUser={currentUser}
          />
        </Suspense>
      )}
    </>
  );
};

export default ReactPlayground;
