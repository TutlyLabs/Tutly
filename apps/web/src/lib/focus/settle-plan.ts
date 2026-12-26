import type { PlannerStore } from "../planner/store";
import { settle } from "./timer";

const due = (store: PlannerStore) => {
  const { sessions, offset } = store.getPlan();
  return settle(sessions, new Date(Date.now() + offset));
};

/**
 * Settles what has ended. Another device may have ended it earlier, so its news
 * come first; without a connection it waits for them.
 */
export async function settlePlan(store: PlannerStore): Promise<void> {
  if (!due(store).sessions?.length) return;
  await store.sync();
  const { isOffline, isClosed } = store.getPlan();
  if (!isOffline && !isClosed) store.change(due(store));
}
