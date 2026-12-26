"use client";

import { Suspense, useState } from "react";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { newDraftName } from "@/lib/drafts/place";
import { useLook } from "@/lib/use-look";
import Playground from "../_components/Playground";
import FolderUpload from "./FileUpload";
import { Skeleton } from "@tutly/ui/skeleton";

const ReactPlayground = ({ currentUser }: { currentUser: any }) => {
  const [filesObj, setFilesObj] = useState<Record<string, string> | undefined>(
    undefined,
  );
  const isNew = useLook() === "new";
  // From the first change on it is one of the drafts.
  const [name] = useState(newDraftName);

  return (
    <>
      {!filesObj ? (
        <>
          {isNew ? (
            <PhoneTitle>React project from this computer</PhoneTitle>
          ) : (
            <h1 className="mt-6 text-center text-2xl font-bold text-orange-300">
              React Playground
            </h1>
          )}
          <FolderUpload setFilesObj={setFilesObj} />
        </>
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
            draftPlace={isNew ? { template: "react", name } : null}
          />
        </Suspense>
      )}
    </>
  );
};

export default ReactPlayground;
