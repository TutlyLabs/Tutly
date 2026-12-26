"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Upload, Video } from "lucide-react";

import { useRefresh } from "@/hooks/use-refresh";
import { groupCourses } from "@/lib/batches";
import { chapterWords } from "@/lib/chapter-words";
import {
  canBeLive,
  nextNumber,
  readPasted,
  toVideoPart,
  whatIsMissing,
} from "@/lib/class-draft";
import { missedWords, toAllBatches } from "@/lib/to-all-batches";
import { refusal, uploads, type VideoUpload } from "@/lib/video-upload/uploads";
import { ALLOWED_MIMES } from "@/lib/video-upload/transfer";
import { useCanUpload } from "@/lib/video-upload/use-can-upload";
import { useStartUpload, useUpload } from "@/lib/video-upload/use-uploads";
import { waitingWords } from "@/lib/video-upload/words";
import { nextWeekTitle, toWeeks } from "@/lib/weeks";
import { api, type RouterOutputs } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Facts, Panel } from "@tutly/ui/panel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Switch } from "@tutly/ui/switch";
import { Textarea } from "@tutly/ui/textarea";
import { toast } from "@tutly/ui/toast";
import { chaptersAsText, parseChapters } from "@tutly/utils/chapters";
import { classTitle, folderTitle, numberInTitle } from "@tutly/utils/titles";
import type { FoundLink } from "@tutly/utils/video-link";

import type { ClassDetails } from "../class-details";
import { FoundVideo, UploadedVideo, useLookedUp } from "./FoundVideo";
import { RunningUpload } from "./RunningUpload";

type CoursePage = RouterOutputs["staffCourses"]["page"];

const NEW_WEEK = "new";
const NO_WEEK = "none";

const two = (value: number) => String(value).padStart(2, "0");
const dayOf = (date: Date) =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const timeOf = (date: Date | null) =>
  date ? `${two(date.getHours())}:${two(date.getMinutes())}` : "";

const videoWords = (
  link: FoundLink | null,
  upload: VideoUpload | null,
  isUploaded: boolean,
  isPrivate: boolean,
) => {
  if (upload && upload.state !== "DONE")
    return waitingWords(upload, "UPLOADING");
  if (upload || isUploaded) return "Upload";
  if (isPrivate) return "Not shared yet";
  switch (link?.kind) {
    case "YOUTUBE":
      return "YouTube";
    case "DRIVE":
      return "Drive";
    case "ZOOM_RECORDING":
      return "Zoom";
    case "OTHER":
      return "Another page";
    default:
      return "Later is fine";
  }
};

/** One page to add a class or to change it. */
export function ClassForm({
  course,
  existing,
}: {
  course: CoursePage;
  existing?: ClassDetails;
}) {
  const id = useId();
  const router = useRouter();
  const canUpload = useCanUpload();
  const refresh = useRefresh();
  const { id: courseId, classList } = course;
  const weeks = useMemo(() => toWeeks(classList), [classList]);
  const number = nextNumber(classList);
  const newWeek = nextWeekTitle(weeks) ?? "";

  const video = existing?.video;
  const isExistingUpload = video?.videoType === "HLS";
  const wasLive = existing?.classType === "LIVE";
  const heldAt = (wasLive ? existing.startTime : null) ?? existing?.createdAt;

  const [title, setTitle] = useState(existing?.title ?? "");
  const [isTitleTyped, setIsTitleTyped] = useState(Boolean(existing));
  const [date, setDate] = useState(() => dayOf(heldAt ?? new Date()));
  const [week, setWeek] = useState(
    existing
      ? (existing.folderId ?? NO_WEEK)
      : (weeks.find((item) => item.id !== NO_WEEK)?.id ?? NEW_WEEK),
  );
  const [weekTitle, setWeekTitle] = useState(newWeek);
  const [text, setText] = useState(
    () => existing?.meetingUrl ?? video?.videoLink ?? "",
  );
  const [later, setLater] = useState(
    () => (existing?.meetingUrl && video?.videoLink) ?? "",
  );
  const [uploadedId, setUploadedId] = useState<string | null>(
    isExistingUpload ? existing!.videoId : null,
  );
  const [uploadId, setUploadId] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const upload = useUpload(uploadId);
  const videoId = upload ? upload.videoId : uploadedId;
  const [plansLive, setPlansLive] = useState(wasLive);
  const [startsAt, setStartsAt] = useState(timeOf(existing?.startTime ?? null));
  const [endsAt, setEndsAt] = useState(timeOf(existing?.endTime ?? null));
  const [meetingId, setMeetingId] = useState(existing?.meetingId ?? "");
  const [passcode, setPasscode] = useState(existing?.meetingPasscode ?? "");
  const [chapterText, setChapterText] = useState(() =>
    video?.chapters.length ? chaptersAsText(video.chapters) : null,
  );
  const [together, setTogether] = useState(true);

  const link = readPasted(text).link;
  const recording = readPasted(later).link;
  const isMeeting = link?.kind === "MEETING";
  const isLive = isMeeting || (plansLive && canBeLive(link));
  const { data: found } = useLookedUp(link);
  const watched = isLive && link?.kind !== "YOUTUBE" ? recording : link;
  const { data: suggested } = useLookedUp(watched);
  // Until somebody writes there, they come from the description.
  const shownChapters =
    chapterText ?? chaptersAsText(suggested?.chapters ?? []);
  const { chapters, without } = parseChapters(shownChapters);
  const draft = {
    ...{ link, recording, uploadedId: videoId, isLive, date, startsAt, endsAt },
    ...{ meetingId, passcode, chapters },
  };
  const missing =
    upload && !upload.videoId
      ? "The upload has not started yet"
      : text.trim() && !link
        ? "This is not a link"
        : whatIsMissing(draft);

  // Only YouTube has names that say something. Files in Drive rarely do.
  const suggestion =
    link?.kind === "YOUTUBE" && !isTitleTyped ? (found?.title ?? null) : null;
  const shownTitle = suggestion ?? title;
  const finalTitle = shownTitle.trim() || `Class ${number}`;

  const paste = (next: string) => {
    setText(next);
    const pasted = readPasted(next);
    if (pasted.link?.kind === "YOUTUBE") setPlansLive(pasted.link.isLive);
    if (pasted.meetingId) setMeetingId(pasted.meetingId);
    if (pasted.passcode) setPasscode(pasted.passcode);
  };
  const remove = () => {
    setText("");
    setMeetingId("");
    setPasscode("");
    setPlansLive(false);
  };

  const startUpload = useStartUpload();
  const fileInput = useRef<HTMLInputElement>(null);
  const choose = (file: File) => {
    const reason = refusal(file);
    setRefused(reason);
    if (!reason) setUploadId(startUpload(file));
  };
  const takeAway = () => {
    if (uploadId) uploads.cancel(uploadId);
    setUploadId(null);
  };
  // Without a class nobody needs the video. A used one goes on.
  useEffect(
    () => () => {
      if (uploadId) uploads.cancel(uploadId);
    },
    [uploadId],
  );

  const { data: courses } = api.staffCourses.list.useQuery(undefined, {
    enabled: !existing,
  });
  const batches = existing
    ? []
    : (groupCourses(courses ?? []).find((group) =>
        group.courses.some((item) => item.id === courseId),
      )?.courses ?? []);
  const others = batches.filter((item) => item.id !== courseId);

  const utils = api.useUtils();
  const create = api.classes.createClass.useMutation();
  const update = api.classes.updateClass.useMutation();
  // Several requests make one class, and a second tap would add it again.
  const [isSaving, setIsSaving] = useState(false);

  /** The same week in another batch, or a new one with that name. */
  const weekIn = async (target: string) => {
    if (week === NO_WEEK) return {};
    const name =
      week === NEW_WEEK
        ? weekTitle.trim()
        : (weeks.find((item) => item.id === week)?.title ?? "");
    if (target === courseId && week !== NEW_WEEK) return { folderId: week };
    const folders = await utils.courses.foldersByCourseId.fetch({ id: target });
    const same = folders.find((item) => folderTitle(item.title) === name);
    if (same) return { folderId: same.id };
    return name ? { folderName: name } : {};
  };

  const spoken =
    numberInTitle(finalTitle) !== null
      ? classTitle(finalTitle).toLowerCase()
      : null;
  const keepUpload = () => {
    if (uploadId) uploads.use(uploadId, spoken ?? finalTitle);
  };

  const save = async () => {
    setIsSaving(true);
    const shared = {
      classTitle: finalTitle,
      // Noon, so that the day is the same on every clock nearby.
      createdAt: new Date(`${date}T12:00`).toISOString(),
      ...toVideoPart(draft),
    };
    try {
      if (existing) {
        await update.mutateAsync({
          ...shared,
          // An unchanged day keeps its time, and with it the order.
          createdAt:
            dayOf(existing.createdAt) === date
              ? existing.createdAt.toISOString()
              : shared.createdAt,
          classId: existing.id,
          courseId,
          ...(await weekIn(courseId)),
        });
        keepUpload();
        toast.saved("class");
        refresh();
        router.push(`/courses/class?id=${courseId}&classId=${existing.id}`);
        return;
      }
      const first = await create.mutateAsync({
        ...shared,
        courseId,
        ...(await weekIn(courseId)),
      });
      keepUpload();
      const name = classTitle(finalTitle);
      const addTo = async (chosen: typeof batches, before: typeof batches) => {
        const { done, missed } = await toAllBatches(chosen, async ({ id }) =>
          // The page is left by then, so it goes past the hook.
          utils.client.classes.createClass.mutate({
            ...shared,
            courseId: id,
            ...(await weekIn(id)),
          }),
        );
        const all = [...before, ...done];
        if (missed.length === 0) {
          toast.done(`${name} added`);
          return;
        }
        toast.failed("", missedWords(name, all, missed), async () => {
          await addTo(missed, all);
          refresh();
        });
      };
      await addTo(
        together ? others : [],
        batches.filter((item) => item.id === courseId),
      );
      refresh();
      router.push(`/courses/class?id=${courseId}&classId=${first.id}`);
    } catch (error) {
      setIsSaving(false);
      toast.failed(existing ? "save the class" : "add the class", error);
    }
  };

  const weekName =
    week === NEW_WEEK
      ? weekTitle
      : (weeks.find((item) => item.id === week)?.title ?? "None");
  // A live class gets its chapters once there is something to watch.
  const canHaveChapters =
    (upload !== null ||
      uploadedId !== null ||
      watched?.kind === "YOUTUBE" ||
      watched?.kind === "DRIVE") &&
    (!isLive || existing !== undefined);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (missing) toast.check(missing);
        else void save();
      }}
      className="mx-auto grid max-w-[73.5rem] grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]"
    >
      <div className="grid content-start gap-6">
        <div>
          <Label htmlFor={`${id}-title`}>Name</Label>
          <Input
            id={`${id}-title`}
            value={shownTitle}
            maxLength={200}
            autoComplete="off"
            placeholder="What is it about?"
            onChange={(event) => {
              setIsTitleTyped(true);
              setTitle(event.currentTarget.value);
            }}
            className="mt-2"
          />
          <Hint>
            {suggestion
              ? "Taken from YouTube."
              : !shownTitle.trim() && `Without a name it is “Class ${number}”.`}
          </Hint>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${id}-date`}>Date</Label>
            <Input
              id={`${id}-date`}
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.currentTarget.value)}
              className="mt-2"
            />
          </div>
          <div>
            <Label htmlFor={`${id}-week`}>Week</Label>
            <Select value={week} onValueChange={setWeek}>
              <SelectTrigger id={`${id}-week`} className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NEW_WEEK}>
                  {newWeek ? `${newWeek}, new` : "A new week"}
                </SelectItem>
                {weeks
                  .filter((item) => item.id !== NO_WEEK)
                  .map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title}
                    </SelectItem>
                  ))}
                <SelectItem value={NO_WEEK}>No week</SelectItem>
              </SelectContent>
            </Select>
            {week === NEW_WEEK && (
              <Input
                aria-label="Name of the new week"
                value={weekTitle}
                maxLength={100}
                onChange={(event) => setWeekTitle(event.currentTarget.value)}
                className="mt-2"
              />
            )}
          </div>
        </div>

        <div>
          <Label htmlFor={`${id}-link`}>Video or live class</Label>
          {upload && !isLive ? (
            <RunningUpload upload={upload} onRemove={takeAway} />
          ) : uploadedId && !isLive ? (
            <UploadedVideo
              onReplace={() => {
                setUploadedId(null);
                setText("");
              }}
            />
          ) : (
            <>
              <div className="relative mt-2">
                <Input
                  id={`${id}-link`}
                  value={text}
                  autoComplete="off"
                  inputMode="url"
                  placeholder="YouTube, Drive, Zoom or Meet"
                  onChange={(event) => paste(event.currentTarget.value)}
                  className="pr-10"
                />
                {!text && (
                  <Link2
                    className="text-muted-foreground pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2"
                    aria-hidden
                  />
                )}
              </div>
              {text.trim() && !link && <Hint>This is not a link.</Hint>}
              {link && (
                <FoundVideo link={link} isLive={isLive} onRemove={remove}>
                  {link.kind === "YOUTUBE" && (
                    <Toggle
                      label="It is a live stream"
                      checked={plansLive}
                      onChange={setPlansLive}
                      className="mt-2"
                    />
                  )}
                </FoundVideo>
              )}
              {!text && !plansLive && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {canUpload && (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => fileInput.current?.click()}
                      >
                        <Upload aria-hidden />
                        Upload a video
                      </Button>
                      <input
                        ref={fileInput}
                        type="file"
                        hidden
                        accept={ALLOWED_MIMES.join(",")}
                        onChange={(event) => {
                          const file = event.currentTarget.files?.[0];
                          event.currentTarget.value = "";
                          if (file) choose(file);
                        }}
                      />
                    </>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setPlansLive(true)}
                  >
                    <Video aria-hidden />
                    Plan a live class
                  </Button>
                </div>
              )}
              {refused && !text && (
                <p role="alert" className="text-danger text-small mt-2">
                  {refused}
                </p>
              )}
              {!text && plansLive && (
                <Hint>
                  The link can come later.{" "}
                  <button
                    type="button"
                    onClick={() => setPlansLive(false)}
                    className="hover:text-foreground cursor-pointer underline underline-offset-3"
                  >
                    It is not live
                  </button>
                </Hint>
              )}
            </>
          )}
        </div>

        {isLive && (
          <div className="grid grid-cols-2 gap-4">
            <Field
              label="Starts"
              type="time"
              value={startsAt}
              onChange={setStartsAt}
            />
            <Field
              label="Ends"
              type="time"
              value={endsAt}
              onChange={setEndsAt}
            />
            {link?.kind === "MEETING" && link.provider === "ZOOM" && (
              <>
                <Field
                  label="Meeting ID"
                  value={meetingId}
                  onChange={setMeetingId}
                />
                <Field
                  label="Passcode"
                  value={passcode}
                  onChange={setPasscode}
                />
              </>
            )}
          </div>
        )}
        {!isLive && link?.kind === "ZOOM_RECORDING" && (
          <Field label="Passcode" value={passcode} onChange={setPasscode} />
        )}

        {existing && isLive && link?.kind !== "YOUTUBE" && (
          <div>
            <Label htmlFor={`${id}-later`}>Recording</Label>
            {videoId ? (
              <UploadedVideo onReplace={() => setUploadedId(null)} />
            ) : (
              <>
                <Input
                  id={`${id}-later`}
                  value={later}
                  autoComplete="off"
                  inputMode="url"
                  placeholder="Paste the link after the class"
                  onChange={(event) => setLater(event.currentTarget.value)}
                  className="mt-2"
                />
                {recording && (
                  <FoundVideo
                    link={recording}
                    isLive={false}
                    onRemove={() => setLater("")}
                  />
                )}
              </>
            )}
          </div>
        )}

        {canHaveChapters && (
          <div>
            <Label htmlFor={`${id}-chapters`}>Chapters</Label>
            <Textarea
              id={`${id}-chapters`}
              value={shownChapters}
              rows={5}
              placeholder={"0:00 Introduction\n6:40 The first example"}
              onChange={(event) => setChapterText(event.currentTarget.value)}
              className="mt-2 max-h-80 min-h-32 leading-relaxed"
            />
            <Hint>
              {shownChapters.trim()
                ? chapterWords(chapters.length, without)
                : "One per line, the time first. You can paste the whole description of a video."}
            </Hint>
          </div>
        )}
      </div>

      <aside className="max-lg:mt-7">
        <Panel
          title={existing ? classTitle(existing.title) : `Class ${number}`}
          className="lg:sticky lg:top-0"
        >
          <Facts
            items={[
              {
                name: "Course",
                value: (
                  <span className="block max-w-50 text-right">
                    {course.title}
                  </span>
                ),
              },
              { name: "Week", value: weekName.replace(/^Week /, "") || "None" },
              isLive
                ? {
                    name: "Live",
                    value: startsAt ? `From ${startsAt}` : "Set the time",
                  }
                : {
                    name: "Video",
                    value: videoWords(
                      link,
                      upload,
                      uploadedId !== null,
                      found?.access === "PRIVATE",
                    ),
                  },
            ]}
          />
          {others.length > 0 && (
            <Toggle
              label={`Also for ${others.map(({ label }) => label).join(", ")}`}
              checked={together}
              onChange={setTogether}
              className="mt-1"
            />
          )}
          <Button type="submit" disabled={isSaving} className="mt-3 w-full">
            {existing ? "Save" : `Add ${spoken ?? `class ${number}`}`}
          </Button>
          {!existing && (
            <p className="text-muted-foreground text-small mt-3 text-center">
              {upload && !isLive && upload.state !== "DONE"
                ? "Students see the class at once, and the video when it is ready."
                : "Students see it at once, and the course chat says so."}
            </p>
          )}
        </Panel>
      </aside>
    </form>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) =>
  children ? (
    <p className="text-muted-foreground text-small mt-1.5">{children}</p>
  ) : null;

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "time";
}) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        autoComplete="off"
        onChange={(event) => onChange(event.currentTarget.value)}
        className="mt-2"
      />
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  className = "",
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}) {
  const id = useId();
  return (
    <div
      className={`flex min-h-11 items-center justify-between gap-3 ${className}`}
    >
      <label
        htmlFor={id}
        className="flex-1 cursor-pointer py-2 text-[0.90625rem] font-semibold"
      >
        {label}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
