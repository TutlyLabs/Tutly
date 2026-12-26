"use client";

import { isTRPCClientError } from "@trpc/client";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import type { CanWrite, EditorFiles } from "@/lib/drafts/files";
import type {
  DraftFiles,
  DraftStart,
  DraftState,
  SaveProblem,
} from "@/lib/drafts/keeper";
import PageLoader from "@/components/loader/PageLoader";
import { draftOf, withDraft } from "@/lib/drafts/files";
import { decideStart, DraftKeeper, stateAtStart } from "@/lib/drafts/keeper";
import { takeAhead } from "@/lib/drafts/ahead";
import { type DraftPlace, nameOf } from "@/lib/drafts/place";
import { createDraftStore } from "@/lib/drafts/store";
import { api } from "@/trpc/react";

interface Draft {
  place: DraftPlace;
  /** In the link, when others may open it. */
  shareId: string | null;
  state: DraftState;
  keeper: DraftKeeper;
  /** What the editor was given last. A new object makes it start from there. */
  given: EditorFiles;
  /** The files of the assignment or template, to start over from. */
  starter: DraftFiles;
  canWrite: CanWrite;
}

const DraftContext = createContext<Draft | null>(null);

/** `null` where nothing is saved. */
export const useDraft = () => useContext(DraftContext);

const OPEN_TIMEOUT_MS = 6_000;

/** The same after a reload, different in every tab. */
function tabId(): string {
  const key = "tutly:tab";
  try {
    const known = sessionStorage.getItem(key);
    if (known) return known;
    const id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function problemOf(error: unknown): SaveProblem {
  if (!isTRPCClientError(error)) return { kind: "offline" };
  const { code } = (error.data ?? {}) as { code?: string };
  switch (code) {
    case "TOO_MANY_REQUESTS":
      return { kind: "busy" };
    case "BAD_REQUEST":
      return { kind: "refused", message: "This project is too large." };
    case "PRECONDITION_FAILED":
      return { kind: "refused", message: error.message };
    case "FORBIDDEN":
    case "NOT_FOUND":
      return {
        kind: "refused",
        message: "This assignment is no longer open to you.",
      };
    default:
      return { kind: "offline" };
  }
}

interface Props {
  /** `null` where nothing should be saved, such as work already handed in. */
  place: DraftPlace | null;
  userId: string;
  starter: EditorFiles;
  canWrite: CanWrite;
  children: (files: EditorFiles) => ReactNode;
}

/** Opens the editor with the saved draft and keeps it saved from then on. */
export function DraftProvider({ place, ...props }: Props) {
  if (!place) return props.children(props.starter);
  return <LoadDraft key={nameOf(place)} place={place} {...props} />;
}

interface Start {
  start: DraftStart;
  tab: string;
  /** Loaded before it was opened, so it is worth another look. */
  mayBeOld: boolean;
  shareId: string | null;
}
type Opened = { isOn: false } | ({ isOn: true } & Start);

function LoadDraft({ place, ...props }: Props & { place: DraftPlace }) {
  const utils = api.useUtils();
  const [opened, setOpened] = useState<Opened | null>(null);
  const { userId } = props;

  useEffect(() => {
    let isCurrent = true;
    const tab = tabId();
    const ahead = takeAhead(nameOf(place));
    const load = () =>
      utils.client.drafts.get.query(
        { place },
        { signal: AbortSignal.timeout(OPEN_TIMEOUT_MS) },
      );
    void (ahead?.catch(load) ?? load())
      .catch(() => "unreachable" as const)
      .then((answer) => {
        if (!isCurrent) return;
        // Without an answer, keeping the work is the safer guess.
        if (answer !== "unreachable" && !answer.isOn)
          return setOpened({ isOn: false });
        const local = createDraftStore(localStorage, {
          userId,
          place: nameOf(place),
          tabId: tab,
        }).read();
        const server = answer === "unreachable" ? answer : answer.draft;
        const start = decideStart(server, local);
        const shareId = answer === "unreachable" ? null : answer.draft?.shareId;
        setOpened({
          isOn: true,
          tab,
          start,
          mayBeOld: ahead !== null,
          shareId: shareId ?? null,
        });
      });
    return () => {
      isCurrent = false;
    };
    // Opened once; the key changes with the place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!opened) return <PageLoader />;
  if (!opened.isOn) return props.children(props.starter);
  return <KeepDraft {...props} {...opened} place={place} />;
}

function KeepDraft({
  place,
  userId,
  starter,
  canWrite,
  start,
  tab,
  mayBeOld,
  shareId,
  children,
}: Props & { place: DraftPlace } & Start) {
  const utils = api.useUtils();
  const name = nameOf(place);
  const channelName = `tutly:drafts:${userId}:${name}`;
  const [state, setState] = useState(() => stateAtStart(start));
  const [given, setGiven] = useState<EditorFiles>(() =>
    start.files ? withDraft(starter, start.files, canWrite) : starter,
  );

  const [keeper] = useState(() => {
    const { drafts } = utils.client;
    return new DraftKeeper({
      server: {
        load: async () => (await drafts.get.query({ place })).draft,
        save: (files, basedOn) => drafts.save.mutate({ place, files, basedOn }),
        judge: problemOf,
      },
      store: createDraftStore(localStorage, {
        userId,
        place: name,
        tabId: tab,
      }),
      files: start.files ?? draftOf(starter, canWrite),
      start,
      onState: setState,
      onReplace: (files) => setGiven(withDraft(starter, files, canWrite)),
      onSaved: () => {
        void utils.drafts.list.invalidate();
        if (!("BroadcastChannel" in window)) return;
        const channel = new BroadcastChannel(channelName);
        channel.postMessage(tab);
        channel.close();
      },
    });
  });

  useEffect(() => {
    const channel =
      "BroadcastChannel" in window ? new BroadcastChannel(channelName) : null;
    channel?.addEventListener("message", ({ data }) => {
      if (data !== tab) void keeper.refresh();
    });
    const onVisible = () =>
      void (document.hidden ? keeper.flush() : keeper.refresh());
    const onOnline = () => void keeper.flush();
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!keeper.isSafe) event.preventDefault();
    };
    keeper.open();
    if (mayBeOld) void keeper.refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onLeave);
      channel?.close();
      void keeper.flush();
      keeper.close();
    };
  }, [keeper, channelName, tab, mayBeOld]);

  const draft = useMemo(
    () => ({
      place,
      shareId,
      state,
      keeper,
      given,
      starter: draftOf(starter, canWrite),
      canWrite,
    }),
    [place, shareId, state, keeper, given, starter, canWrite],
  );
  return (
    <DraftContext.Provider value={draft}>
      {children(given)}
    </DraftContext.Provider>
  );
}
