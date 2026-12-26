"use client";

import { useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";

import { onDay, Paper, PAPER_WIDTH } from "@/components/certificate/Paper";
import { SubjectLogo } from "@/components/learn/SubjectLogo";
import { counted } from "@/components/portfolio/types";
import { useHeading } from "@/components/shell/heading";
import { loadWithRetry } from "@/lib/load-with-retry";
import { getPreviewUrl } from "@/lib/constants";
import { saveDataUrl } from "@/lib/native-files";
import { copyLink } from "@/lib/profile-link";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@tutly/ui/alert-dialog";
import { Button } from "@tutly/ui/button";
import { EmptyPage } from "@tutly/ui/empty-page";
import { LoadError } from "@tutly/ui/empty-state";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";

type Mine = RouterOutputs["certificates"]["mine"];
type Certificate = Mine["certificates"][number];
type OpenCourse = Mine["open"][number];

export default function MyCertificates() {
  useHeading("Certificates");
  const query = api.certificates.mine.useQuery();
  if (query.isPending) return <Loading />;
  if (query.isError) return <LoadError onRetry={() => void query.refetch()} />;
  const { certificates, open, studentName, collegeLogo } = query.data;
  if (certificates.length + open.length === 0)
    return (
      <EmptyPage thing="memo" title="Your certificates show here">
        Finish a course, and you can get one that anyone can check.
      </EmptyPage>
    );
  return (
    <div className="*:first:mt-0">
      {certificates.length > 0 && (
        <Section title="Yours">
          <ul className="grid gap-x-8 gap-y-9 lg:grid-cols-2">
            {certificates.map((certificate) => (
              <Finished
                key={certificate.number}
                certificate={certificate}
                logo={collegeLogo}
              />
            ))}
          </ul>
        </Section>
      )}
      {open.length > 0 && (
        <Section
          title={certificates.length > 0 ? "Not finished" : "Your courses"}
        >
          <Rows>
            {open.map((course) => (
              <Unfinished
                key={course.courseId}
                course={course}
                studentName={studentName}
              />
            ))}
          </Rows>
        </Section>
      )}
    </div>
  );
}

/** One A4 page across, as a PDF. */
async function save(paper: HTMLElement, name: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    loadWithRetry(() => import("html2canvas")),
    loadWithRetry(() => import("jspdf")),
  ]);
  // It measures fonts with an inline picture; our base styles make it a block,
  // and then every line of text sits too low.
  const inline = document.createElement("style");
  inline.textContent = "body > div > img { display: inline !important }";
  document.head.append(inline);
  const canvas = await html2canvas(paper, {
    // Drawn at the size of the paper, however small it stands on the screen.
    onclone: (_, copy) => {
      copy.parentElement!.style.width = `${PAPER_WIDTH}px`;
    },
    windowWidth: PAPER_WIDTH * 1.5,
    scale: 2.7,
    useCORS: true,
    backgroundColor: "#ffffff",
  }).finally(() => inline.remove());
  const pdf = new jsPDF({ orientation: "landscape", format: "a4" });
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 297, 210);
  await saveDataUrl(pdf.output("datauristring"), `${name}.pdf`);
}

function Finished({
  certificate,
  logo,
}: {
  certificate: Certificate;
  logo: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [isSaving, setSaving] = useState(false);
  const { number, courseTitle, finishedAt, takenBackAt } = certificate;

  const download = async () => {
    const paper = box.current?.querySelector<HTMLElement>("[data-paper]");
    if (!paper) return;
    setSaving(true);
    await save(paper, `Certificate ${courseTitle} ${number}`).catch(
      (error: unknown) => toast.failed("make the PDF", error, download),
    );
    setSaving(false);
  };
  const share = async () => {
    const url = `${getPreviewUrl()}/certificate/${number}`;
    if (navigator.share)
      await navigator.share({ title: courseTitle, url }).catch(() => undefined);
    else if ((await copyLink(url)) === "copied") toast.copied("link");
  };

  return (
    <li>
      <div
        ref={box}
        className={
          takenBackAt
            ? "rounded-item overflow-hidden opacity-45 shadow-[0_0_0_1px_var(--line)] grayscale"
            : "rounded-item overflow-hidden shadow-[0_0_0_1px_var(--line)]"
        }
      >
        <Paper paper={certificate} logo={logo} />
      </div>
      <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-3">
        <div className="min-w-0 flex-1 basis-52">
          <h3 className="text-item">{courseTitle}</h3>
          <p className="text-muted-foreground text-small">
            {takenBackAt
              ? `No longer valid since ${onDay(takenBackAt)}. Ask your college.`
              : onDay(finishedAt)}
          </p>
        </div>
        {!takenBackAt && (
          <div className="flex gap-2 max-md:w-full max-md:*:flex-1">
            <Button variant="secondary" onClick={() => void share()}>
              <Share2 />
              Share
            </Button>
            <Button
              variant="secondary"
              onClick={() => void download()}
              disabled={isSaving}
            >
              <Download />
              {isSaving ? "Making it" : "PDF"}
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

function Unfinished({
  course,
  studentName,
}: {
  course: OpenCourse;
  studentName: string;
}) {
  const { courseTitle, handedIn, assignments, endDate, waitsFor } = course;
  const facts =
    waitsFor === "COURSE_END" && endDate
      ? `Everything is handed in. The course ends on ${onDay(endDate)}`
      : assignments === 0
        ? "No assignments yet"
        : waitsFor
          ? `${handedIn} of ${counted(assignments, "assignment")} handed in`
          : "Everything is handed in";
  return (
    <Row
      lead={<SubjectLogo course={courseTitle} size={42} />}
      title={courseTitle}
      facts={facts}
    >
      {!waitsFor && (
        <GetCertificate courseId={course.courseId} studentName={studentName} />
      )}
    </Row>
  );
}

function GetCertificate({
  courseId,
  studentName,
}: {
  courseId: string;
  studentName: string;
}) {
  const utils = api.useUtils();
  const issue = api.certificates.issue.useMutation({
    onSuccess: async () => {
      await utils.certificates.mine.invalidate();
      toast.done("Your certificate is ready");
    },
    onError: (error) => toast.failed("make the certificate", error),
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button disabled={issue.isPending}>Get certificate</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Is your name right?</AlertDialogTitle>
          <AlertDialogDescription>
            <b className="text-foreground mb-3 block text-lg font-semibold">
              {studentName}
            </b>
            It stays on the certificate as it is now. The certificate gets a
            number, and whoever has it can check your name, the course, the
            college and the date.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => issue.mutate({ courseId })}>
            Get certificate
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="grid gap-8 lg:grid-cols-2"
    >
      {[0, 1].map((each) => (
        <Skeleton key={each} className="rounded-item aspect-[1123/794]" />
      ))}
    </div>
  );
}
