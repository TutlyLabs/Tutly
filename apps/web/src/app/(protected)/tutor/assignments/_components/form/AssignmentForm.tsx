"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleDashed, FileText } from "lucide-react";

import { DueDateChoices } from "@/app/(protected)/courses/class/_components/DueDateChoices";
import RichTextEditor from "@/components/editor/LazyRichTextEditor";
import { ALL_WORK, workFilesHref } from "@/components/teach/work-links";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { useRefresh } from "@/hooks/use-refresh";
import { groupCourses } from "@/lib/batches";
import { indiaDay } from "@/lib/due-date";
import { capital, dayName } from "@/lib/when";
import { api, type RouterOutputs } from "@/trpc/react";
import { FileType } from "@tutly/db/browser";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Panel } from "@tutly/ui/panel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Stepper } from "@tutly/ui/stepper";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";
import { classTitle } from "@tutly/utils/titles";

import type { StaffWorkPage } from "../one/StaffAssignment";
import { useBatches } from "../one/use-batches";
import { DeleteAssignment } from "./DeleteAssignment";
import { changeFor } from "./other-batch";
import { kindOf, namesIn, templateOf, type StarterFile } from "./starter";
import { StarterFiles } from "./StarterFiles";

type CoursePage = RouterOutputs["staffCourses"]["page"];
type Mode = StaffWorkPage["mode"];

const NO_CLASS = "none";
const MOST_ATTEMPTS = 20;
const IMAGES = ["jpeg", "jpg", "png", "gif", "svg", "webp"];

/** Ways to hand in that can be chosen. Older ones stay as they are. */
const MODES: { mode: Mode; label: string }[] = [
  { mode: "SANDBOX", label: "Work in the browser" },
  { mode: "EXTERNAL_LINK", label: "A link" },
];
const OLDER_MODES: Partial<Record<Mode, string>> = {
  HTML_CSS_JS: "A web page",
  REACT: "A React app",
  WORKSPACE: "A workspace",
  GIT: "A repository",
};

const pageOf = (id: string) => `/assignments/detail?id=${id}`;

/** One page to add an assignment or to change it. */
export function AssignmentForm({
  course,
  classId: firstClass,
  existing,
}: {
  course: CoursePage;
  classId: string | null;
  existing?: StaffWorkPage;
}) {
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const utils = api.useUtils();
  const { classList } = course;
  const now = new Date();
  const newest = classList.find(({ heldAt }) => heldAt <= now) ?? classList[0];

  const [title, setTitle] = useState(existing?.title ?? "");
  const [isTitleTyped, setTitleTyped] = useState(Boolean(existing));
  const [classId, setClassId] = useState(
    firstClass ?? (existing ? NO_CLASS : (newest?.id ?? NO_CLASS)),
  );
  const [mode, setMode] = useState<Mode>(existing?.mode ?? "SANDBOX");
  const [files, setFiles] = useState<StarterFile[]>([]);
  const [chosenKind, setKind] = useState<string>();
  // Older texts are not in the format of the editor and stay until changed.
  const [text, setText] = useState<unknown>();
  const [link, setLink] = useState(existing?.link ?? "");
  const [due, setDue] = useState(
    existing?.dueDate ? indiaDay(existing.dueDate) : "",
  );
  const [attempts, setAttempts] = useState(existing?.attempts ?? 1);
  const [notIn, setNotIn] = useState<ReadonlySet<string>>(new Set());

  const names = namesIn(files);
  const kind = chosenKind ?? kindOf(files);
  const suggestion = (!isTitleTyped && names.topics[0]) || null;
  const name = (suggestion ?? title).trim();
  const hasText =
    text === undefined
      ? Boolean(existing?.details ?? existing?.detailsJson)
      : text !== null;
  const tasks = existing
    ? existing.tests.filter(({ isHidden }) => !isHidden).map((t) => t.name)
    : mode === "SANDBOX"
      ? names.tests
      : [];
  const chosenClass = classList.find((cls) => cls.id === classId);

  const { data: courses } = api.staffCourses.list.useQuery(undefined, {
    enabled: !existing,
  });
  const others = existing
    ? []
    : (
        groupCourses((courses ?? []).filter(({ isOver }) => !isOver)).find(
          (group) => group.courses.some((item) => item.id === course.id),
        )?.courses ?? []
      ).filter((item) => item.id !== course.id);
  const together = others.filter((item) => !notIn.has(item.id));
  const inBatches = useBatches(existing?.id, course.id).filter(
    (item) => item.id !== existing?.id,
  );
  const toggles = existing ? inBatches : others;

  const create = api.attachments.createAttachment.useMutation();
  const update = api.attachments.updateAttachment.useMutation();
  const saveFiles =
    api.attachments.updateAttachmentSandboxTemplate.useMutation();
  const copy = api.attachments.copyAssignments.useMutation();
  const keys = useIdempotencyKey();
  const [isSaving, setSaving] = useState(false);
  /** After a failure halfway, a second try must not add it again. */
  const added = useRef<string>(undefined);

  const isDirty =
    !isSaving && (isTitleTyped ? title !== (existing?.title ?? "") : false);
  const isTouched = isDirty || text !== undefined || files.length > 0;
  useEffect(() => {
    if (!isTouched) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isTouched]);

  const edited = { title: name, link: link.trim(), due, attempts, mode, text };
  const changeOthers = async (before: StaffWorkPage) => {
    for (const { id: assignmentId } of inBatches) {
      if (notIn.has(assignmentId)) continue;
      const other = await utils.client.staffWork.one.query({ assignmentId });
      await update.mutateAsync({
        ...changeFor(other, before, edited),
        id: other.id,
        attachmentType: "ASSIGNMENT",
        courseId: other.course.id,
        classId: other.class?.id,
      });
    }
  };

  const copyIntoOthers = async (assignmentId: string) => {
    const into = together.map((item) => item.id);
    if (into.length === 0) return;
    const options = await utils.client.attachments.getCopyOptions.query({
      fromCourseId: course.id,
      intoCourseIds: into,
    });
    const item = options.assignments.find((one) => one.id === assignmentId);
    const missing = (item?.into ?? []).filter((one) => !one.alreadyThere);
    if (missing.length === 0) return;
    const payload = {
      fromCourseId: course.id,
      into: missing.map((one) => ({
        courseId: one.courseId,
        assignments: [{ id: assignmentId, classId: one.suggestedClassId }],
      })),
    };
    await copy.mutateAsync({
      ...payload,
      idempotencyKey: keys.keyFor(payload),
    });
  };

  const save = async () => {
    const shared = {
      title: name,
      courseId: course.id,
      classId: classId === NO_CLASS ? undefined : classId,
      link: link.trim() || undefined,
      ...(text === undefined
        ? {
            details: existing?.details ?? undefined,
            detailsJson: existing?.detailsJson ?? undefined,
          }
        : { detailsJson: text }),
      dueDate: due ? new Date(due) : undefined,
      attachmentType: "ASSIGNMENT" as const,
      maxSubmissions: attempts,
      submissionMode: mode,
    };
    setSaving(true);
    let doing = existing ? "save the assignment" : "add the assignment";
    try {
      if (existing) {
        await update.mutateAsync({ ...shared, id: existing.id });
        doing = `change it in ${inBatches.map(({ label }) => label).join(", ")}`;
        await changeOthers(existing);
        toast.saved("assignment");
        refresh();
        router.push(pageOf(existing.id));
        return;
      }
      if (added.current) {
        await update.mutateAsync({ ...shared, id: added.current });
      } else {
        added.current = (await create.mutateAsync(shared)).id;
      }
      const assignmentId = added.current;
      if (mode === "SANDBOX" && files.length > 0) {
        doing = "save the files";
        await saveFiles.mutateAsync({
          id: assignmentId,
          sandboxTemplate: templateOf(kind, files),
        });
      }
      doing = `add it to ${together.map(({ label }) => label).join(", ")}`;
      await copyIntoOthers(assignmentId);
      toast.done(`${name} added`, { detail: "Students see it" });
      refresh();
      router.push(pageOf(assignmentId));
    } catch (error) {
      toast.failed(doing, error);
      setSaving(false);
    }
  };

  const classWords = chosenClass
    ? classTitle(chosenClass.title)
    : "Without a class";
  const canChangeMode = !existing || existing.handedIn === 0;
  const modes = OLDER_MODES[mode]
    ? [{ mode, label: OLDER_MODES[mode] }, ...MODES]
    : MODES;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (name) void save();
        else toast.check("Give it a name first");
      }}
      className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
    >
      <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-6">
        <div>
          <Label htmlFor={`${id}-title`}>Name</Label>
          <Input
            id={`${id}-title`}
            value={suggestion ?? title}
            maxLength={200}
            autoComplete="off"
            placeholder="What is it about?"
            onChange={(event) => {
              setTitleTyped(true);
              setTitle(event.currentTarget.value);
            }}
            className="mt-2"
          />
          {suggestion && <Hint>Found in your tests.</Hint>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${id}-class`}>Class</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger id={`${id}-class`} className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {classList.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>
                    {classTitle(cls.title)}, {dayName(cls.heldAt)}
                  </SelectItem>
                ))}
                <SelectItem value={NO_CLASS}>Without a class</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor={`${id}-mode`}>Handed in as</Label>
            <Select
              value={mode}
              onValueChange={(value) => setMode(value as Mode)}
              disabled={!canChangeMode}
            >
              <SelectTrigger id={`${id}-mode`} className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {modes.map((one) => (
                  <SelectItem key={one.mode} value={one.mode}>
                    {one.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {mode === "SANDBOX" &&
          (existing ? (
            <div className="flex flex-wrap items-center gap-3">
              <FileText
                aria-hidden
                className="text-muted-foreground size-4.5 shrink-0"
              />
              <p className="min-w-0 flex-1 text-[0.9375rem] font-medium">
                Starter code and tests
              </p>
              <Button asChild variant="secondary" size="sm">
                <Link href={workFilesHref(existing.id)}>Open the files</Link>
              </Button>
            </div>
          ) : (
            <StarterFiles
              files={files}
              kind={kind}
              onChange={setFiles}
              onKind={setKind}
            />
          ))}

        <div>
          <p className="mb-2 text-[0.90625rem] font-semibold">Text</p>
          <RichTextEditor
            initialValue={existing?.detailsJson ?? existing?.details ?? ""}
            onChange={(value: string) =>
              setText(value ? (JSON.parse(value) as unknown) : null)
            }
            allowUpload
            fileUploadOptions={{
              fileType: FileType.ATTACHMENT,
              associatingId: existing?.id ?? "",
              allowedExtensions: IMAGES,
            }}
          />
          {!hasText && tasks.length > 0 && (
            <Hint>Without a text, students read the tasks from the tests.</Hint>
          )}
        </div>

        <div>
          <Label htmlFor={`${id}-link`}>Link</Label>
          <Input
            id={`${id}-link`}
            type="url"
            value={link}
            autoComplete="off"
            placeholder="A design or a document, if there is one"
            onChange={(event) => setLink(event.currentTarget.value)}
            className="mt-2"
          />
        </div>

        <div className="grid items-start gap-x-8 gap-y-6 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <Label htmlFor={`${id}-due`}>Due date</Label>
            <Input
              id={`${id}-due`}
              type="date"
              value={due}
              onChange={(event) => setDue(event.currentTarget.value)}
              className="mt-2 mb-2.5"
            />
            <DueDateChoices value={due} onChange={setDue} />
            <Hint>
              Students can still hand in after this day. Until it is over, they
              see how many tests passed, but not which ones failed.
            </Hint>
          </div>
          <div className="justify-self-start">
            <p className="mb-2 text-[0.90625rem] font-semibold">Attempts</p>
            <Stepper
              label="Attempts"
              value={attempts}
              min={1}
              max={Math.max(MOST_ATTEMPTS, attempts)}
              onChange={setAttempts}
            />
          </div>
        </div>
        {existing && (
          <DeleteAssignment
            id={existing.id}
            title={existing.title}
            backTo={`${ALL_WORK}?course=${course.id}`}
          />
        )}
      </div>

      <aside className="flex flex-col gap-4 max-lg:mt-7">
        <Panel title="What students see">
          <p className="text-item">{name || "The name"}</p>
          <p className="text-muted-foreground text-small">{classWords}</p>
          {tasks.length > 0 ? (
            <ul className="mt-2 grid gap-1.5 text-[0.90625rem]">
              {tasks.map((task) => (
                <li key={task} className="flex gap-2">
                  <CircleDashed
                    aria-hidden
                    className="text-muted-foreground mt-0.75 size-4 shrink-0"
                  />
                  <span className="min-w-0 break-words">{capital(task)}</span>
                </li>
              ))}
            </ul>
          ) : (
            !hasText && (
              <p className="text-muted-foreground mt-2 text-[0.90625rem]">
                No text and no tests, so nobody knows what to do yet.
              </p>
            )
          )}
        </Panel>
        <Panel className="lg:sticky lg:top-0">
          {toggles.map(({ id: other, label }) => (
            <div
              key={other}
              className="flex min-h-11 items-center justify-between gap-3"
            >
              <label
                htmlFor={`${id}-${other}`}
                className="flex-1 cursor-pointer py-2 text-[0.90625rem] font-semibold"
              >
                {existing ? "Also in" : "Also for"} {label}
              </label>
              <Switch
                id={`${id}-${other}`}
                checked={!notIn.has(other)}
                onCheckedChange={(on) =>
                  setNotIn((before) => {
                    const next = new Set(before);
                    if (on) next.delete(other);
                    else next.add(other);
                    return next;
                  })
                }
              />
            </div>
          ))}
          <Button type="submit" disabled={isSaving} className="mt-1 w-full">
            {existing ? "Save" : "Publish"}
          </Button>
          <p className="text-muted-foreground text-small mt-3 text-center">
            {existing
              ? "Students see the change at once."
              : "Students see it at once, and the course chat says so."}
          </p>
        </Panel>
      </aside>
    </form>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => (
  <p className="text-muted-foreground text-small mt-1.5">{children}</p>
);
