"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { IoMdDownload } from "react-icons/io";

import { loadWithRetry } from "@/lib/load-with-retry";
import { saveDataUrl } from "@/lib/native-files";
import type { RouterOutputs } from "@/trpc/react";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { ScrollArea, ScrollBar } from "@tutly/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";

import Certificate from "./Certificate";

type CertificateData =
  RouterOutputs["certificates"]["getStudentCertificateData"];
type Course = CertificateData["courses"][number];
type User = CertificateData["currentUser"];

export default function StudentCertificate({
  user,
  data,
}: {
  user: User;
  data: CertificateData;
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [activeCourse, setActiveCourse] = useState(
    data.courses[0]?.courseId || "",
  );

  const downloadCertificate = async (courseTitle: string) => {
    const certificateElement = document.getElementById(
      `certificate-${courseTitle}`,
    );
    if (!certificateElement) return;

    setIsLoading(true);
    try {
      const { default: html2canvas } = await loadWithRetry(
        () => import("html2canvas"),
      );
      const canvas = await html2canvas(certificateElement);
      const imgData = canvas.toDataURL("image/png");
      await saveDataUrl(imgData, `${user.name}_${courseTitle}_Certificate.png`);
    } catch (error) {
      console.error("Failed to generate certificate:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const renderCertificate = (course: Course) => {
    if (
      course.assignmentsSubmitted !== course.totalAssignments ||
      course.totalAssignments <= 0
    ) {
      return (
        <div className="mx-auto max-w-3xl rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-center">
          <p className="text-foreground text-base font-semibold">
            Almost there 🎯
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Complete all assignments to unlock the {course.courseTitle}{" "}
            certificate.
          </p>
          <p className="text-foreground mt-3 text-xs font-medium tabular-nums">
            {course.assignmentsSubmitted} / {course.totalAssignments}{" "}
            assignments completed
          </p>
        </div>
      );
    }

    return (
      <ScrollArea className="w-full">
        <div className="mx-auto w-[800px]">
          <Certificate
            id={`certificate-${course.courseTitle}`}
            studentName={user.name}
            courseTitle={course.courseTitle}
            organizationName={user.organizationName}
          />
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    );
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      <div>
        <h1 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
          Certificates
        </h1>
        <p className="text-muted-foreground text-sm">
          Download your completion certificates.
        </p>
      </div>

      <AlertDialog open={isLoading}>
        <AlertDialogContent className="flex items-center justify-center">
          <AlertDialogDescription className="text-center">
            <Loader2 className="mx-auto mb-4 h-8 w-8 animate-spin" />
            Download in progress...
          </AlertDialogDescription>
        </AlertDialogContent>
      </AlertDialog>

      <Tabs
        value={activeCourse}
        onValueChange={setActiveCourse}
        className="space-y-3"
      >
        <ScrollArea className="-mx-3 sm:mx-0">
          <TabsList className="bg-muted/40 mx-3 inline-flex h-9 w-max items-center gap-1 rounded-lg p-1 sm:mx-0">
            {data.courses.map((course: Course) => (
              <TabsTrigger
                key={course.courseId}
                value={course.courseId}
                className="data-[state=active]:bg-background data-[state=active]:text-foreground h-7 rounded-md px-3 text-xs font-medium whitespace-nowrap data-[state=active]:shadow-sm"
              >
                {course.courseTitle}
              </TabsTrigger>
            ))}
          </TabsList>
          <ScrollBar orientation="horizontal" className="hidden" />
        </ScrollArea>

        {data.courses.map((course: Course) => (
          <TabsContent
            key={course.courseId}
            value={course.courseId}
            className="m-0 space-y-3"
          >
            {course.assignmentsSubmitted === course.totalAssignments && (
              <div className="flex justify-end">
                <Button
                  onClick={() => void downloadCertificate(course.courseTitle)}
                  className="gap-2"
                  size="sm"
                >
                  <IoMdDownload className="h-4 w-4" />
                  Download Certificate
                </Button>
              </div>
            )}
            <div>{renderCertificate(course)}</div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
