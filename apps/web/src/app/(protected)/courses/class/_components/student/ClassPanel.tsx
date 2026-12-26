"use client";

import dynamic from "next/dynamic";
import Link from "next/link";

import {
  allClassesWords,
  classWords,
  markWords,
  type Outline,
} from "@/components/learn/ClassRow";
import { LiveQuestions } from "@/components/learn/LiveQuestions";
import type { SessionUser } from "@/lib/auth";
import { dueDay, dueWords } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import { cn } from "@tutly/utils";

import type { ClassDetails } from "../class-details";
import { ClassFile } from "../ClassFile";
import { ClassList } from "../ClassList";
import { PanelTabs } from "../PanelTabs";

const ClassNotes = dynamic(() => import("../ClassNotes"), {
  loading: () => <p className="text-muted-foreground">Loading</p>,
});

export function ClassPanel({
  user,
  details,
  outline,
  isRunning,
  className,
}: {
  user: SessionUser;
  details: ClassDetails;
  outline: Outline;
  /** Everybody has a question then, and nobody hands something in. */
  isRunning: boolean;
  className?: string;
}) {
  const { course, classes, coming, teacher } = outline;
  const work = {
    id: "work",
    label: "Work",
    content: <Work details={details} outline={outline} />,
  };
  const notes = {
    id: "notes",
    label: "Notes",
    keeps: true,
    content: (
      <ClassNotes
        user={user}
        classId={details.id}
        courseId={course.id}
        knowsTime={details.video.can.resume}
      />
    ),
  };
  if (isRunning) {
    const questions = {
      id: "questions",
      label: "Questions",
      keeps: true,
      content: (
        <LiveQuestions classId={details.id} teacherName={teacher.name} />
      ),
    };
    return (
      <PanelTabs
        // Its own tabs, so that "Work" is first again afterwards.
        key="running"
        className={className}
        tabs={[questions, notes, work]}
      />
    );
  }
  return (
    <PanelTabs
      className={className}
      tabs={[
        work,
        notes,
        {
          id: "classes",
          label: "Classes",
          content: (
            <ClassList
              courseId={course.id}
              classId={details.id}
              classes={[...[...classes].reverse(), ...coming]}
              factsOf={classWords}
              all={allClassesWords(outline)}
            />
          ),
        },
      ]}
    />
  );
}

const LABEL = "text-muted-foreground text-[0.8125rem]";

function Work({
  details,
  outline,
}: {
  details: ClassDetails;
  outline: Outline;
}) {
  const isIt = (item: { id: string }) => item.id === details.id;
  const coming = outline.coming.find(isIt);
  const work = (coming ?? outline.classes.find(isIt))?.work;
  const files = details.attachments.filter(
    (item) => item.attachmentType !== "ASSIGNMENT",
  );
  if (!work?.length && files.length === 0) {
    return (
      <p className="text-muted-foreground m-auto max-w-55 py-10 text-center">
        <b className="text-foreground text-item block">
          {coming ? "Nothing to hand in yet" : "Nothing to hand in"}
        </b>
        {coming
          ? "An assignment for this class shows up here."
          : "This class has no assignment. Your notes stay with it."}
      </p>
    );
  }
  return (
    <>
      {work?.map((item, index) => (
        <Assignment key={item.id} item={item} first={index === 0} />
      ))}
      {files.length > 0 && (
        <div className={cn("mt-auto", work?.length && "pt-6")}>
          <p className={LABEL}>Files</p>
          <ul className="divide-line divide-y">
            {files.map((file) => (
              <li key={file.id}>
                <ClassFile file={file} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Assignment({
  item: { id, title, status, dueDate, maxSubmissions },
  first,
}: {
  item: Outline["classes"][number]["work"][number];
  first: boolean;
}) {
  const todo = status.kind === "todo";
  const due = todo && dueDate ? dueWords(dueDate) : null;
  const label = todo
    ? "To hand in"
    : status.kind === "waiting"
      ? "With your mentor"
      : "Marked";
  const attempts =
    maxSubmissions === 1
      ? "You can hand it in once."
      : maxSubmissions
        ? `You can hand it in ${maxSubmissions} times.`
        : "";
  return (
    <div className={cn(!first && "border-line mt-5 border-t pt-4")}>
      <p className={LABEL}>{label}</p>
      <h2 className="mt-0.5 mb-2 text-[1.1875rem] leading-tight font-[650] tracking-[-0.025em]">
        {title}
      </h2>
      <p className="text-muted-foreground">
        {due && (
          <>
            <b
              className={cn(
                "font-semibold",
                due.urgent ? "text-danger" : "text-foreground",
              )}
            >
              {dueDay(dueDate!)}
            </b>
            , {due.detail}.{" "}
          </>
        )}
        {todo && `${status.started ? "Started. " : ""}${attempts}`}
        {status.kind === "waiting" &&
          "Your mentor has it. The mark shows here."}
        {status.kind === "marked" &&
          `${markWords(status.score, status.maxScore)}.`}
      </p>
      <Button
        asChild
        variant={todo && first ? "default" : "secondary"}
        className="mt-3 w-full"
      >
        <Link href={`/assignments/detail?id=${id}`}>
          {!todo
            ? "Look at your work"
            : status.started
              ? "Continue"
              : "Start the assignment"}
        </Link>
      </Button>
    </div>
  );
}
