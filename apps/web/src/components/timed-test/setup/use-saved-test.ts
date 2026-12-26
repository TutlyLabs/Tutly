import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/trpc/react";
import { toast } from "@tutly/ui/toast";

import type { TestForm } from "./test-form";
import { editTestHref } from "./links";
import { toSave } from "./test-form";

const PAUSE_MS = 900;

type Saving = "saved" | "saving" | "unsaved" | "failed";

/**
 * Keeps the test on the server. A draft saves itself, one that students know
 * about only when the teacher says so. Everything goes one after the other, so
 * nothing older ever lands on top.
 */
export function useSavedTest({
  testId,
  courseId,
  first,
  isPlanned,
}: {
  testId?: string;
  courseId: string;
  first: TestForm;
  isPlanned: boolean;
}) {
  const [form, setForm] = useState(first);
  const [id, setId] = useState(testId);
  const [saving, setSaving] = useState<Saving>("saved");
  const utils = api.useUtils();
  const { mutateAsync } = api.papers.saveTest.useMutation();

  const latest = useRef(first);
  const saved = useRef(first);
  const known = useRef(testId);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Nothing else is written meanwhile. */
  const inTurn = useCallback(<T>(work: () => Promise<T>): Promise<T> => {
    const next = chain.current.then(work, work);
    chain.current = next.catch(() => undefined);
    return next;
  }, []);

  const save = useCallback(
    (planned: boolean, isForced = false) =>
      inTurn(async () => {
        clearTimeout(timer.current);
        const sending = latest.current;
        if (!isForced && sending === saved.current && known.current)
          return known.current;
        setSaving("saving");
        try {
          const answer = await mutateAsync(
            toSave(sending, { testId: known.current, courseId }, planned),
          );
          if (!known.current) {
            known.current = answer.id;
            setId(answer.id);
            window.history.replaceState(null, "", editTestHref(answer.id));
          }
          saved.current = sending;
          setSaving(latest.current === sending ? "saved" : "unsaved");
          void utils.papers.list.invalidate();
          return answer.id;
        } catch (error) {
          setSaving("failed");
          throw error;
        }
      }),
    [courseId, inTurn, mutateAsync, utils],
  );

  const change = useCallback(
    (changes: Partial<TestForm>) => {
      latest.current = { ...latest.current, ...changes };
      setForm(latest.current);
      setSaving("unsaved");
      if (isPlanned) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        save(false).catch((error: unknown) =>
          toast.failed("save the draft", error, () => save(false)),
        );
      }, PAUSE_MS);
    },
    [isPlanned, save],
  );

  const isOpen = saving !== "saved";
  useEffect(() => {
    if (!isOpen) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isOpen]);
  // Another page of Tutly: what was typed last still goes out.
  const leave = useRef(() => undefined as unknown);
  useEffect(() => {
    leave.current = () =>
      !isPlanned &&
      latest.current !== saved.current &&
      save(false).catch(() => undefined);
  });
  useEffect(() => () => void leave.current(), []);

  return {
    id,
    form,
    saving,
    change,
    inTurn,
    /** The test on the server as it stands here, with its id. */
    flush: () => save(isPlanned),
    plan: () => save(true, true),
    makeDraft: () => save(false, true),
  };
}
