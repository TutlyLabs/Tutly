"use client";

import html2canvas from "html2canvas";
import Image from "next/image";
import { Award, Download, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { saveDataUrl } from "@/lib/native-files";
import type { RouterOutputs } from "@/trpc/react";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { EmptyState } from "@tutly/ui/empty-state";
import { PageHeader } from "@tutly/ui/page-header";
import { ScrollArea, ScrollBar } from "@tutly/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";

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
        <Card>
          <EmptyState
            icon={<Lock />}
            title="Certificate locked"
            description={`Complete all assignments to unlock the ${course.courseTitle} certificate.`}
            action={
              <div className="flex w-full max-w-xs flex-col items-center gap-4">
                <div className="w-full">
                  <div className="text-muted-foreground mb-1.5 flex items-center justify-between text-xs tabular-nums">
                    <span>Assignments completed</span>
                    <span>
                      {course.assignmentsSubmitted}/{course.totalAssignments}
                    </span>
                  </div>
                  <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full rounded-full"
                      style={{
                        width: `${
                          course.totalAssignments > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (course.assignmentsSubmitted /
                                    course.totalAssignments) *
                                    100,
                                ),
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href="/assignments">Go to assignments</Link>
                </Button>
              </div>
            }
          />
        </Card>
      );
    }

    return (
      <ScrollArea className="bg-card w-full rounded-xl border p-4 shadow-xs">
        <div className="mx-auto w-[800px]">
          <div
            id={`certificate-${course.courseTitle}`}
            className="relative h-[566px] w-[800px]"
          >
            <Image
              src="/gold_template.png"
              alt="Certificate"
              fill
              className="object-cover"
              priority
            />
            <div className="absolute top-[40%] left-1/2 w-[70%] -translate-x-1/2 -translate-y-1/2 transform text-center text-3xl font-bold text-black uppercase">
              {user.name}
            </div>
            <div className="absolute top-[55%] left-1/2 w-[75%] -translate-x-1/2 -translate-y-1/2 transform text-center text-lg leading-relaxed font-medium text-[#333]">
              This certificate is awarded to{" "}
              <span className="font-bold">{user.name}</span> for successfully
              completing the{" "}
              <span className="font-bold">{course.courseTitle}</span> Course. We
              recognize their dedication and hard work in acquiring the skills
              necessary for this course.
            </div>
            <div className="absolute top-[70%] left-16 flex flex-col items-center">
              <Image
                src="/signature.png"
                alt="Signature"
                width={160}
                height={80}
                className="h-auto w-40"
              />
              <p className="text-sm font-bold text-gray-600">Rajesh Thappeta</p>
              <p className="text-xs text-gray-600">Course Instructor</p>
            </div>
            <div className="absolute top-[88%] left-1/2 -translate-x-1/2 transform text-center text-sm font-semibold text-[#555]">
              Presented by <span className="text-blue-900">Tutly</span>
            </div>
          </div>
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Certificates"
        description="Download your completion certificates."
      />

      <AlertDialog open={isLoading}>
        <AlertDialogContent className="flex items-center justify-center sm:max-w-md">
          <AlertDialogTitle className="sr-only">
            Downloading certificate
          </AlertDialogTitle>
          <AlertDialogDescription className="text-center">
            <Loader2 className="text-muted-foreground mx-auto mb-3 size-5 animate-spin" />
            Download in progress...
          </AlertDialogDescription>
        </AlertDialogContent>
      </AlertDialog>

      {data.courses.length === 0 && (
        <Card>
          <EmptyState
            icon={<Award />}
            title="No certificates yet"
            description="Certificates appear here once you are enrolled in a course and finish its assignments."
            action={
              <Button asChild size="sm" variant="outline">
                <Link href="/courses">Go to courses</Link>
              </Button>
            }
          />
        </Card>
      )}

      <Tabs
        value={activeCourse}
        onValueChange={setActiveCourse}
        className={data.courses.length === 0 ? "hidden" : "flex flex-col gap-4"}
      >
        <TabsList className="max-w-full self-start">
          {data.courses.map((course: Course) => (
            <TabsTrigger key={course.courseId} value={course.courseId}>
              {course.courseTitle}
            </TabsTrigger>
          ))}
        </TabsList>

        {data.courses.map((course: Course) => (
          <TabsContent
            key={course.courseId}
            value={course.courseId}
            className="m-0 space-y-4"
          >
            {course.assignmentsSubmitted === course.totalAssignments && (
              <div className="flex justify-end">
                <Button
                  onClick={() => void downloadCertificate(course.courseTitle)}
                >
                  <Download />
                  Download certificate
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
