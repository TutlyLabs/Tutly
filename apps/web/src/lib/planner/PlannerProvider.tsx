"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { api } from "@/trpc/react";

import type { PlannerStorage } from "./storage";
import type { Plan, PlannerStore } from "./store";
import type { Change, CourseWork } from "./types";
import { forgetPlans, storageOf } from "./storage";
import { createPlannerStore } from "./store";

const ASK_EVERY_MS = 5 * 60_000;
const TIMEOUT_MS = 20_000;

interface Planner {
  store: PlannerStore;
  storage: PlannerStorage;
}

const PlannerContext = createContext<Planner | null>(null);

let current: PlannerStore | null = null;

/** Before signing out: sends what is waiting, but does not wait for long. */
export async function leavePlan() {
  const patience = new Promise((resolve) => setTimeout(resolve, 3000));
  await Promise.race([current?.sync(), patience]);
  current?.stop();
  current = null;
  forgetPlans();
}

/** Give it the user's id as `key`: another person has another plan. */
export function PlannerProvider({
  userId,
  children,
}: {
  userId: string;
  children: React.ReactNode;
}) {
  const { client } = api.useUtils();
  const [planner] = useState<Planner>(() => {
    const storage = storageOf(userId);
    const store = createPlannerStore(storage, (request) =>
      client.planner.sync.mutate(request, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }),
    );
    return { storage, store };
  });

  useEffect(() => {
    const { store } = planner;
    current = store;
    forgetPlans({ except: userId });
    void store.sync();
    const ask = () => {
      if (document.visibilityState === "visible") void store.sync();
    };
    const hear = (event: StorageEvent) => store.hear(event.key);
    const timer = setInterval(ask, ASK_EVERY_MS);
    window.addEventListener("online", ask);
    window.addEventListener("storage", hear);
    document.addEventListener("visibilitychange", ask);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", ask);
      window.removeEventListener("storage", hear);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [planner, userId]);

  return (
    <PlannerContext.Provider value={planner}>
      {children}
    </PlannerContext.Provider>
  );
}

/** Only a student who is signed in themselves has one. */
export const useHasPlan = () => useContext(PlannerContext) !== null;

function usePlanner(): Planner {
  const planner = useContext(PlannerContext);
  if (!planner) throw new Error("usePlan needs a PlannerProvider");
  return planner;
}

export function usePlan(): Plan & { change: (changes: Change[]) => void } {
  const { store } = usePlanner();
  const plan = useSyncExternalStore(store.subscribe, store.getPlan);
  return useMemo(() => ({ ...plan, change: store.change }), [plan, store]);
}

/** What the courses ask for, also without a connection. */
export function useCourseWork(): {
  work: CourseWork | undefined;
  isFailed: boolean;
  retry: () => void;
} {
  const { storage } = usePlanner();
  const { data, dataUpdatedAt, isError, refetch } =
    api.planner.courseWork.useQuery(undefined, {
      initialData: storage.readWork,
      initialDataUpdatedAt: 0,
      staleTime: 60_000,
      refetchOnWindowFocus: true,
    });
  useEffect(() => {
    if (data && dataUpdatedAt > 0) storage.writeWork(data);
  }, [data, dataUpdatedAt, storage]);
  return { work: data, isFailed: isError, retry: () => void refetch() };
}

/** The time now, renewed each minute and when the page is looked at again. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const renew = () => setNow(new Date());
    const timer = setInterval(renew, 60_000);
    document.addEventListener("visibilitychange", renew);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", renew);
    };
  }, []);
  return now;
}
