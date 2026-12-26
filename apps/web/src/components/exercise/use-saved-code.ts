"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/trpc/react";
import type { Language } from "@tutly/utils/code-run";
import { isLanguage } from "@tutly/utils/code-run";

import { createSaver, type SaveStatus, type Snapshot } from "./saver";
import type { OpenedExercise } from "./use-code-run";

/** Browsers may refuse it, in a private window for example. */
const store = {
  read(key: string) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  write(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Then it is only on the server.
    }
  },
};

const LANGUAGE = "exercise:language";
const keptKey = (id: string) => `exercise:${id}`;

interface Kept extends Snapshot {
  version: number | null;
}

/** What was written while the server could not be reached. */
function readKept(id: string, version: number | null): Snapshot | null {
  try {
    const kept = JSON.parse(store.read(keptKey(id)) ?? "null") as Kept | null;
    return kept?.version === version && isLanguage(kept.language) ? kept : null;
  } catch {
    return null;
  }
}

/** After the last letter has reached the server. */
const SAVED = JSON.stringify("saved");

/** What is known without the server. */
export function whereCodeIs(id: string) {
  const kept = store.read(keptKey(id));
  if (kept === null) return "";
  return kept === SAVED
    ? "Your code is saved."
    : "What you wrote is kept on this device.";
}

/** The code of every language, saved by itself. */
export function useSavedCode(
  exercise: OpenedExercise,
  languages: Language[],
  onStatus: (status: SaveStatus) => void,
  /** Not for an exercise that is only tried out. */
  isKept = true,
) {
  const { id, saved, starters } = exercise;
  const [first] = useState(() => {
    const kept = isKept ? readKept(id, saved?.version ?? null) : null;
    const last = store.read(LANGUAGE);
    const wanted = [
      kept?.language,
      saved?.language,
      last,
      exercise.usualLanguage,
      languages[0],
    ];
    return {
      kept,
      codes: kept?.codes ?? saved?.codes ?? {},
      language: (wanted.find(
        (language) =>
          isLanguage(language) && exercise.languages.includes(language),
      ) ?? exercise.languages[0]!) as Language,
    };
  });
  const [language, setLanguage] = useState(first.language);
  const [codes, setCodes] = useState<Snapshot["codes"]>(first.codes);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [newer, setNewer] = useState<number | null>(null);

  const save = api.exercises.saveCode.useMutation({
    // The page says it beside the code.
    onError: () => undefined,
  });
  const utils = api.useUtils();
  const latest = useRef({ language, codes, save: save.mutateAsync, onStatus });
  useEffect(() => {
    latest.current = { language, codes, save: save.mutateAsync, onStatus };
  });

  const [saver] = useState(() =>
    createSaver({
      basedOn: saved?.version ?? null,
      save: (snapshot) => latest.current.save({ id, ...snapshot }),
      onStatus: (next, version) => {
        setStatus(next);
        if (next === "saved") store.write(keptKey(id), SAVED);
        if (next === "outdated") setNewer(version);
        latest.current.onStatus(next);
      },
    }),
  );
  const version = useRef(saved?.version ?? null);

  const change = useCallback(
    (snapshot: Snapshot) => {
      // Known at once, also to what happens before the next render.
      Object.assign(latest.current, snapshot);
      setCodes(snapshot.codes);
      setLanguage(snapshot.language);
      if (!isKept) return;
      const kept: Kept = { ...snapshot, version: version.current };
      store.write(keptKey(id), JSON.stringify(kept));
      saver.change(snapshot);
    },
    [id, isKept, saver],
  );

  useEffect(() => {
    if (first.kept) saver.change(first.kept);
    const leave = () => {
      if (document.visibilityState === "hidden") void saver.flush();
    };
    const online = () => void saver.flush();
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", leave);
      window.removeEventListener("online", online);
      void saver.flush();
    };
  }, [first.kept, saver]);

  const code = codes[language] ?? starters[language] ?? "";
  return {
    language,
    code,
    isStarter: code === (starters[language] ?? ""),
    status,
    write: (text: string) => {
      const { language, codes } = latest.current;
      change({ language, codes: { ...codes, [language]: text } });
    },
    choose: (next: Language) => {
      store.write(LANGUAGE, next);
      change({ language: next, codes: latest.current.codes });
    },
    reset: () => {
      const others = { ...latest.current.codes };
      delete others[language];
      change({ language, codes: others });
    },
    /** Before handing in, so nothing newer is on the way. */
    flush: saver.flush,
    settle: saver.settle,
    keepMine: () => {
      const { language, codes } = latest.current;
      saver.continueFrom(newer, { language, codes });
    },
    takeNewer: async () => {
      const { saved } = await utils.exercises.open.fetch(
        { id },
        { staleTime: 0 },
      );
      if (!saved) return;
      setCodes(saved.codes);
      if (saved.language) setLanguage(saved.language);
      version.current = saved.version;
      saver.continueFrom(saved.version, null);
    },
  };
}
export type SavedCode = ReturnType<typeof useSavedCode>;
