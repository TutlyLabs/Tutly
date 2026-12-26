"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CodeXml,
  FileUp,
  Link2,
  PenLine,
} from "lucide-react";

import type { RouterOutputs } from "@/trpc/react";
import { useFileUpload } from "@/components/useFileUpload";
import { api } from "@/trpc/react";
import { FileType } from "@tutly/db/browser";
import { Button } from "@tutly/ui/button";
import { Row, Rows } from "@tutly/ui/row";
import { toast } from "@tutly/ui/toast";

import type { Page, Work } from "../types";
import { SkillTile, Tile, WorkTile } from "../marks";
import { inMonth, webLink } from "../types";
import { EditDialog } from "./EditDialog";
import { Field } from "./Field";
import { useSaved } from "./use-saved";
import { WorkForm } from "./WorkForm";

export type HandIn = RouterOutputs["portfolio"]["handIns"][number];

const MOST = 6;
const FIRST_HAND_INS = 5;

const WAITS_WORDS = {
  COLLEGE: "Your college keeps this one private",
  DEADLINE: "You can show it once the deadline has passed",
  SCORE: "You can show it once it has a score",
} as const;

/** What the owner has to know about a chosen piece; others do not see it then. */
function stateOf({ owner, takenDown, kind }: Work) {
  if (takenDown) return "Taken down by your college";
  if (owner?.isGone)
    return kind === "RUN" || kind === "LINK"
      ? "The hand-in was deleted, so others do not see it"
      : "The file was deleted, so others do not see it";
  if (owner?.waitsFor === "DEADLINE")
    return "Others see it once the deadline has passed";
  if (owner?.waitsFor === "SCORE") return "Others see it once it has a score";
  return owner?.waitsFor ? WAITS_WORDS.COLLEGE : null;
}

export const factsOf = (handIn: HandIn) => {
  if (handIn.waitsFor) return WAITS_WORDS[handIn.waitsFor];
  if (handIn.testsPassed) return "All tests passed";
  if (handIn.reviewedAt) return "Reviewed by a mentor";
  return `Handed in, ${inMonth(handIn.handedInAt)}`;
};

export function HandInTile({ handIn }: { handIn: HandIn }) {
  const [skill] = handIn.skills;
  return skill ? (
    <SkillTile skill={skill} />
  ) : (
    <Tile icon={handIn.kind === "CODE" ? CodeXml : Link2} />
  );
}

function Chosen({
  works,
  onEdit,
}: {
  works: Work[];
  onEdit: (work: Work) => void;
}) {
  const saved = useSaved();
  const arrange = api.portfolio.arrange.useMutation({
    onSuccess: () => saved("Order saved"),
    onError: (error) => toast.failed("change the order", error),
  });
  const move = (index: number, by: number) => {
    const ids = works.map(({ id }) => id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id!);
    arrange.mutate({ ids });
  };
  return (
    <Rows>
      {works.map((work, index) => (
        <Row
          key={work.id}
          lead={<WorkTile work={work} size={40} />}
          title={work.title}
          facts={
            stateOf(work) ?? (index === 0 ? "Shows first and large" : null)
          }
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Move ${work.title} up`}
            disabled={index === 0 || arrange.isPending}
            onClick={() => move(index, -1)}
          >
            <ArrowUp />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-ml-3"
            aria-label={`Move ${work.title} down`}
            disabled={index === works.length - 1 || arrange.isPending}
            onClick={() => move(index, 1)}
          >
            <ArrowDown />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onEdit(work)}
          >
            Edit
          </Button>
        </Row>
      ))}
    </Rows>
  );
}

/** Adds something that is not a hand-in. */
function Other() {
  const saved = useSaved();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<"LINK" | "TEXT" | null>(null);
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("");
  const add = api.portfolio.add.useMutation({
    onSuccess: async () => {
      await saved("Added to your page");
      setKind(null);
      setTitle("");
      setValue("");
    },
    onError: (error) => toast.failed("add this", error),
  });
  const { uploadFile, isUploading } = useFileUpload({
    fileType: FileType.OTHER,
    allowedExtensions: ["jpg", "jpeg", "png", "webp", "pdf", "mp4", "webm"],
    onUpload: async (file) => {
      await add.mutateAsync({
        source: { fileId: file.id },
        title: file.name.replace(/\.[^.]+$/, "").slice(0, 80),
      });
    },
  });
  const submit = () => {
    if (kind === "TEXT") {
      add.mutate({ source: { text: value }, title });
      return;
    }
    const link = webLink(value.trim());
    if (link) add.mutate({ source: { link }, title });
    else toast.check("This is not a web address");
  };

  if (kind)
    return (
      <div className="grid gap-4">
        <Field
          label="Title"
          value={title}
          onChange={setTitle}
          maxLength={80}
          autoFocus
        />
        {kind === "TEXT" ? (
          <Field
            label="Text"
            value={value}
            onChange={setValue}
            maxLength={5000}
            rows={7}
          />
        ) : (
          <Field
            label="Link"
            value={value}
            onChange={setValue}
            inputMode="url"
            placeholder="example.com/my-film"
          />
        )}
        <div className="flex gap-2">
          <Button
            type="button"
            disabled={!title.trim() || !value.trim() || add.isPending}
            onClick={submit}
          >
            Add
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setKind(null)}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  return (
    <div className="flex flex-wrap gap-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/webm"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file)
            uploadFile(file).catch((error: unknown) =>
              toast.failed("upload the file", error),
            );
        }}
      />
      <Button
        type="button"
        variant="secondary"
        disabled={isUploading || add.isPending}
        onClick={() => input.current?.click()}
      >
        <FileUp />
        {isUploading ? "Uploading" : "Picture, PDF or video"}
      </Button>
      <Button type="button" variant="secondary" onClick={() => setKind("LINK")}>
        <Link2 />
        Link
      </Button>
      <Button type="button" variant="secondary" onClick={() => setKind("TEXT")}>
        <PenLine />
        Text
      </Button>
    </div>
  );
}

export function useAddHandIn() {
  const saved = useSaved();
  return api.portfolio.add.useMutation({
    onSuccess: () => saved("It is on your page"),
    onError: (error) => toast.failed("add this", error),
  });
}

export function WorkDialog({
  page,
  onClose,
}: {
  page: Page;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [showsAll, setShowsAll] = useState(false);
  const handIns = api.portfolio.handIns.useQuery();
  const add = useAddHandIn();
  const works = page.work;
  const work = works.find(({ id }) => id === editing);
  if (work) return <WorkForm work={work} onClose={() => setEditing(null)} />;

  const chosen = new Set(works.map(({ owner }) => owner?.submissionId));
  const free = (handIns.data ?? []).filter(
    ({ submissionId }) => !chosen.has(submissionId),
  );
  const shown = showsAll ? free : free.slice(0, FIRST_HAND_INS);
  const isFull = works.length >= MOST;
  return (
    <EditDialog
      title="Your work"
      text={`Up to ${MOST} pieces. Fewer good ones say more than many.`}
      onClose={onClose}
      className="sm:max-w-150"
    >
      {works.length > 0 && (
        <Chosen works={works} onEdit={({ id }) => setEditing(id)} />
      )}
      {!isFull && (
        <>
          {free.length > 0 && (
            <div>
              <h3 className="text-small mb-1 font-semibold">
                From your hand-ins
              </h3>
              <Rows>
                {shown.map((handIn) => (
                  <Row
                    key={handIn.submissionId}
                    lead={<HandInTile handIn={handIn} />}
                    title={handIn.title}
                    facts={[
                      handIn.course && <span key="c">{handIn.course}</span>,
                      <span key="f">{factsOf(handIn)}</span>,
                    ]}
                  >
                    {!handIn.waitsFor && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={add.isPending}
                        onClick={() =>
                          add.mutate({
                            source: { submissionId: handIn.submissionId },
                          })
                        }
                      >
                        Add
                        <span className="sr-only"> {handIn.title}</span>
                      </Button>
                    )}
                  </Row>
                ))}
              </Rows>
              {shown.length < free.length && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="mt-2.5"
                  onClick={() => setShowsAll(true)}
                >
                  All {free.length}
                </Button>
              )}
            </div>
          )}
          <div>
            <h3 className="text-small mb-2 font-semibold">Something else</h3>
            <Other />
          </div>
        </>
      )}
    </EditDialog>
  );
}
