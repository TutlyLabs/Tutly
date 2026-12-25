import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";

import { refreshData } from "./use-refresh";

const MARKS = [["assignments", "getAssignmentEvaluateData"], { id: "1" }];
const NOTE = [["notes", "getNote"], { id: "1" }];

it("loads what is on screen again, but not notes being written", async () => {
  const client = new QueryClient();
  const show = async (queryKey: unknown[]) => {
    const load = vi.fn().mockResolvedValue("loaded");
    const observer = new QueryObserver(client, { queryKey, queryFn: load });
    observer.subscribe(() => undefined);
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data).toBeDefined(),
    );
    return load;
  };
  const marks = await show(MARKS);
  const note = await show(NOTE);

  await refreshData(client);

  expect(marks).toHaveBeenCalledTimes(2);
  expect(note).toHaveBeenCalledTimes(1);
  client.clear();
});
