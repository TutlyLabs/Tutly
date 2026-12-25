"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { nextSearch, readTableState, type TableParams } from "./table-state";

const SEARCH_DELAY = 300;

/** Table state lives in the URL, so it survives reloads, Back and shared links. */
export function useTableUrl(defaults: {
  limit: number;
  view?: "table" | "grid";
}) {
  const params = useSearchParams();
  const { limit, view = "table" } = defaults;
  const state = useMemo(
    () =>
      readTableState(new URLSearchParams(params.toString()), { limit, view }),
    [params, limit, view],
  );

  const update = useCallback((changes: TableParams, replace = false) => {
    const { pathname, search } = window.location;
    const next = nextSearch(search, changes);
    if (next === search) return;
    window.history[replace ? "replaceState" : "pushState"](
      null,
      "",
      pathname + next,
    );
  }, []);

  const [draft, setDraft] = useState(state.search);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setDraft(state.search), [state.search]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const setSearch = useCallback(
    (value: string) => {
      setDraft(value);
      clearTimeout(timer.current);
      timer.current = setTimeout(
        () => update({ search: value.trim() || null }, true),
        value ? SEARCH_DELAY : 0,
      );
    },
    [update],
  );

  return { state, update, search: draft, setSearch };
}
