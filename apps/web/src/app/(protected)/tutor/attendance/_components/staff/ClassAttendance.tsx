"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Play } from "lucide-react";
import { toast } from "sonner";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import { useHeading } from "@/components/shell/heading";
import { SearchBox } from "@/components/teach/SearchBox";
import { TabCount } from "@/components/teach/SubTabs";
import { capital, dayName, timeOfDay } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Parts } from "@tutly/ui/parts";
import { RowMark } from "@tutly/ui/row";
import { Tabs, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { classTitle } from "@tutly/utils/titles";

import { AddReports, type SavedReports } from "../reports/AddReports";
import { plural } from "../reports/types";
import { ClassSkeleton } from "./AttendanceSkeleton";
import { ClassMenu } from "./ClassMenu";
import { ClassPeople, type PeopleTab } from "./ClassPeople";
import { attendanceHref } from "./ClassRows";
import { DropReports } from "./DropReports";
import { Split } from "./Split";

const HOME = "/tutor/attendance";
const PAGE = "mx-auto max-w-[73.5rem]";

type Head = RouterOutputs["attendances"]["classHead"];

export default function ClassAttendance({ classId }: { classId: string }) {
  const { user } = useAuthSession();
  const { data, isError, refetch } = api.attendances.classHead.useQuery({
    classId,
  });
  useHeading("Attendance", HOME);

  if (!data)
    return isError ? (
      <LoadError onRetry={() => void refetch()} className={PAGE} />
    ) : (
      <ClassSkeleton />
    );
  return <Loaded head={data} canChange={user?.role === "INSTRUCTOR"} />;
}

function Loaded({ head, canChange }: { head: Head; canChange: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [files, setFiles] = useState<readonly File[] | null>(null);
  const href = attendanceHref(head.id);

  const add = (chosen: readonly File[]) => {
    setFiles(chosen);
    router.push(`${href}&add=1`);
  };
  const onSaved = ({ present, openNames }: SavedReports) => {
    router.replace(href);
    setFiles(null);
    toast.success("Attendance saved", {
      description: `${present} present.${
        openNames > 0
          ? ` ${plural(openNames, "name is", "names are")} still open.`
          : ""
      }`,
    });
  };
  const upload = useMemo(
    () => ({
      classes: [
        {
          id: head.id,
          courseId: head.course.id,
          title: head.title,
          number: head.number,
          heldAt: head.heldAt,
          hasTime: head.hasTime,
          recorded: head.isTaken ? Math.max(1, head.present + head.early) : 0,
        },
      ],
      courses: [{ ...head.course, students: head.students }],
    }),
    [head],
  );

  if (files && params.has("add"))
    return (
      <div className={PAGE}>
        <AddReports
          files={files}
          classId={head.id}
          classes={upload.classes}
          courses={upload.courses}
          onSaved={onSaved}
        />
      </div>
    );
  return (
    <div className={PAGE}>
      <header className="mb-6.5 flex items-center gap-3 md:gap-4">
        <RowMark className="bg-primary text-primary-foreground text-base md:size-14 md:text-xl">
          {head.number ?? <CalendarDays />}
        </RowMark>
        <div className="min-w-0 flex-1">
          <h2 className="text-title">{classTitle(head.title)}</h2>
          <Parts className="text-muted-foreground mt-0.5">
            {[
              `${capital(dayName(head.heldAt))}${head.hasTime ? `, ${timeOfDay(head.heldAt)}` : ""}`,
              canChange
                ? plural(head.students, "student")
                : `your ${plural(head.students, "student")}`,
              head.course.title,
            ]}
          </Parts>
        </div>
        {canChange && head.isTaken && <ClassMenu head={head} onFiles={add} />}
      </header>
      {head.isTaken ? (
        <Taken head={head} canChange={canChange} />
      ) : head.report ? (
        <p className="text-muted-foreground">
          Nobody in the report is placed yet.{" "}
          {canChange && <OpenNamesLink head={head} />}
        </p>
      ) : canChange ? (
        <DropReports multiple={false} title="No report yet" onFiles={add}>
          Add the report of the meeting, the rest takes a minute.
        </DropReports>
      ) : (
        <p className="text-muted-foreground">
          No report yet. You see here who was there as soon as it is added.
        </p>
      )}
    </div>
  );
}

function Taken({ head, canChange }: { head: Head; canChange: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);

  const { present, early, students, report } = head;
  const away = Math.max(0, students - present - early);
  const tabs: { name: PeopleTab; label: string; count: number }[] = [
    { name: "away", label: "Not there", count: away },
    { name: "early", label: "Left early", count: early },
    { name: "present", label: "Present", count: present },
    { name: "all", label: "Everyone", count: students },
  ];
  const wanted = params.get("tab");
  const tab = tabs.find(({ name }) => name === wanted)?.name ?? "away";

  return (
    <>
      <Split present={present} early={early} away={away} />
      <div className="mt-8 mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Tabs
          value={tab}
          onValueChange={(name) =>
            router.replace(`${attendanceHref(head.id)}&tab=${name}`, {
              scroll: false,
            })
          }
          className="max-w-full"
        >
          <TabsList aria-label="Students of this class" className="max-w-full">
            {tabs.map(({ name, label, count }) => (
              <TabsTrigger key={name} value={name}>
                {label} <TabCount>{count}</TabCount>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <SearchBox
          label="Name or roll number"
          value={text}
          onChange={setText}
          className="w-full md:w-62.5"
        />
      </div>
      {tab === "away" && <SendRecording head={head} />}
      <ClassPeople
        key={tab}
        classId={head.id}
        tab={tab}
        search={search}
        canChange={canChange}
      />
      {report && (
        <p className="text-muted-foreground text-small mt-5">
          Report added by {report.by.name}, {dayName(new Date(report.at))}.
          Present from {report.presentFrom} minutes.{" "}
          {canChange && <OpenNamesLink head={head} />}
        </p>
      )}
    </>
  );
}

function OpenNamesLink({ head: { report } }: { head: Head }) {
  if (!report || report.openNames === 0) return null;
  return (
    <Link
      href={`${HOME}/names`}
      className="text-foreground font-medium underline underline-offset-4"
    >
      {plural(report.openNames, "open name")}
    </Link>
  );
}

function SendRecording({ head }: { head: Head }) {
  const { id: classId, canSendTo, hasRecording, recordingSentAt } = head;
  const utils = api.useUtils();
  const send = api.attendances.sendRecording.useMutation({
    onSuccess: ({ sent }) =>
      toast.success(
        sent > 0
          ? `Sent to ${plural(sent, "student")}`
          : "Everybody has it already",
      ),
    onSettled: () => utils.attendances.classHead.invalidate({ classId }),
  });
  if (!hasRecording || (canSendTo === 0 && !recordingSentAt)) return null;
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-box mt-3.5 mb-1.5 flex flex-wrap items-center gap-4 px-4 py-3.5 md:flex-nowrap"
    >
      <RowMark className="bg-track text-foreground size-11">
        <Play />
      </RowMark>
      <div className="min-w-0 flex-1 basis-[calc(100%-5rem)] leading-[1.4] md:basis-0">
        <h3 className="text-item">
          {canSendTo > 0 ? "Send them the recording" : "Recording sent"}
        </h3>
        <p className="text-muted-foreground text-small">
          {canSendTo === 0
            ? `Everybody who was not there got a notice, the last one ${sentWords(recordingSentAt!)}.`
            : `${plural(canSendTo, "student gets", "students get")} a notice with a link to this class.${
                recordingSentAt
                  ? ` The others got it ${sentWords(recordingSentAt)}.`
                  : ""
              }`}
        </p>
      </div>
      {canSendTo > 0 && (
        <Button
          className="max-md:w-full"
          disabled={send.isPending}
          onClick={() => send.mutate({ classId })}
        >
          {send.isPending ? "Sending…" : `Send to ${canSendTo}`}
        </Button>
      )}
    </section>
  );
}

function sentWords(at: Date) {
  const day = dayName(at);
  return /^\d/.test(day) ? `on ${day}` : day;
}
