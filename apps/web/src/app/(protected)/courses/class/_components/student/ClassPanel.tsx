"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ChevronRight, FileText, Link2, Video } from "lucide-react";

import {
  allClassesWords,
  classHref,
  classWords,
  markWords,
  type Outline,
} from "@/components/learn/ClassRow";
import type { SessionUser } from "@/lib/auth";
import { dueWords } from "@/lib/when";
import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { cn } from "@tutly/utils";
import { classTitle, folderTitle } from "@tutly/utils/titles";

import type { ClassDetails } from "./StudentClass";

const ClassNotes = dynamic(() => import("./ClassNotes"), {
  loading: () => <p className="text-muted-foreground">Loading</p>,
});

const ContentPreview = dynamic(() => import("@/components/ContentPreview"));

const BODY =
  "mt-0 min-h-0 flex-1 overflow-y-auto px-1.5 pt-4.5 pb-3.5 text-[0.90625rem] data-[state=inactive]:hidden";

export function ClassPanel({
  user,
  details,
  outline,
  className,
}: {
  user: SessionUser;
  details: ClassDetails;
  outline: Outline;
  className?: string;
}) {
  const [tab, setTab] = useState("work");
  const [notesOpened, setNotesOpened] = useState(false);
  return (
    // The height comes from the video next to it, the content scrolls inside.
    <section
      data-slot="panel"
      className={cn("bg-panel rounded-panel relative lg:min-h-100", className)}
    >
      <Tabs
        value={tab}
        onValueChange={(next) => {
          setTab(next);
          if (next === "notes") setNotesOpened(true);
        }}
        className="flex flex-col p-3.5 pb-0 lg:absolute lg:inset-0"
      >
        <TabsList className="!m-0 w-full shrink-0 !overflow-visible !p-0">
          {[
            ["work", "Work"],
            ["notes", "Notes"],
            ["classes", "Classes"],
          ].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value!}
              className="data-[state=active]:!bg-raised data-[state=active]:!text-foreground dark:data-[state=active]:!bg-track flex-1 data-[state=active]:!shadow-[0_1px_2px_#00000014]"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="work" className={cn(BODY, "flex flex-col")}>
          <Work details={details} outline={outline} />
        </TabsContent>
        {/* Stays in place once opened, so nothing typed is lost. */}
        <TabsContent
          value="notes"
          forceMount={notesOpened || undefined}
          className={BODY}
        >
          {(notesOpened || tab === "notes") && (
            <ClassNotes
              user={user}
              classId={details.id}
              courseId={outline.course.id}
              knowsTime={details.video.can.resume}
            />
          )}
        </TabsContent>
        <TabsContent value="classes" className={cn(BODY, "flex flex-col")}>
          <ClassList outline={outline} classId={details.id} />
        </TabsContent>
      </Tabs>
    </section>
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
                <File file={file} />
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
              {due.day.startsWith("Was")
                ? due.day
                : `Due ${due.day.toLowerCase()}`}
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

function File({ file }: { file: ClassDetails["attachments"][number] }) {
  const Icon =
    file.attachmentType === "ZOOM"
      ? Video
      : file.attachmentType === "GITHUB"
        ? Link2
        : FileText;
  const row = "flex items-center gap-2.5 py-2";
  const content = (
    <>
      <Icon className="text-muted-foreground size-4.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate font-[550]">{file.title}</span>
      <span className="text-muted-foreground shrink-0 text-[0.8125rem]">
        {kindOf(file)}
      </span>
    </>
  );
  if (hasText(file)) {
    return (
      <Dialog>
        <DialogTrigger
          className={cn(
            row,
            "w-full cursor-pointer rounded-lg text-left underline-offset-4 hover:underline",
          )}
        >
          {content}
        </DialogTrigger>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{file.title}</DialogTitle>
          </DialogHeader>
          <ContentPreview
            content={file.details ?? ""}
            jsonContent={file.detailsJson}
          />
          {file.link && (
            <Button asChild variant="secondary" className="justify-self-start">
              <a href={file.link} target="_blank" rel="noopener noreferrer">
                Open the link
              </a>
            </Button>
          )}
        </DialogContent>
      </Dialog>
    );
  }
  return file.link ? (
    <a
      href={file.link}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(row, "rounded-lg underline-offset-4 hover:underline")}
    >
      {content}
    </a>
  ) : (
    <span className={row}>{content}</span>
  );
}

/** The editor stores an empty text as a document without any words. */
const hasText = ({
  details,
  detailsJson,
}: ClassDetails["attachments"][number]) =>
  !!details?.trim() ||
  /"type":"(text|image)"/.test(JSON.stringify(detailsJson ?? null));

function kindOf({ attachmentType, link }: ClassDetails["attachments"][number]) {
  if (attachmentType === "GITHUB") return "GitHub";
  if (attachmentType === "ZOOM") return "Zoom";
  const extension = /\.([a-z0-9]{2,4})(?:[?#]|$)/i.exec(
    link?.split("/").pop() ?? "",
  )?.[1];
  return extension?.toUpperCase() ?? (link ? "Link" : "Text");
}

/** The folder of this class in teaching order, coming classes last. */
function ClassList({
  outline,
  classId,
}: {
  outline: Outline;
  classId: string;
}) {
  const { course, classes, coming } = outline;
  const everything = [...[...classes].reverse(), ...coming];
  const current = everything.find((item) => item.id === classId);
  const folder = current?.folder ?? null;
  const list = everything.filter((item) => item.folder?.id === folder?.id);
  return (
    <>
      <h2 className="mb-2 text-[1.1875rem] leading-tight font-[650] tracking-[-0.025em]">
        {folder ? folderTitle(folder.title) : "Classes"}
      </h2>
      <ol className="mb-3">
        {list.map((item) => {
          const isCurrent = item.id === classId;
          return (
            <li key={item.id}>
              <Link
                href={classHref(course.id, item.id)}
                aria-current={isCurrent ? "page" : undefined}
                className={cn(
                  "-mx-2 grid grid-cols-[1.625rem_minmax(0,1fr)] gap-x-2.5 rounded-[10px] px-2.5 py-2.25 leading-[1.35]",
                  isCurrent
                    ? "bg-raised dark:bg-track"
                    : "hover:bg-(--ghost-hover)",
                )}
              >
                <span className="text-muted-foreground font-semibold">
                  {item.number}
                </span>
                <span className="font-[550]">{classTitle(item.title)}</span>
                {item.number === null && (
                  <span className="text-muted-foreground col-start-2 text-[0.8125rem]">
                    {classWords(item)}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
      <Link
        href={`/courses/detail?id=${course.id}`}
        className="text-muted-foreground text-small hover:text-foreground mt-auto inline-flex items-center gap-1 font-medium"
      >
        {allClassesWords(outline)}
        <ChevronRight className="size-4" aria-hidden />
      </Link>
    </>
  );
}
