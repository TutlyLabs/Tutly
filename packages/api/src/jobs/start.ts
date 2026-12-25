import { startLocalSchedule } from "./local-schedule";
import { jobs } from "./registry";
import { startJobWorker } from "./worker";

/** Call once when a server process starts. */
export function startJobs(): void {
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.JOBS_WORKER === "off") return;
  if (process.env.REDIS_URL) startJobWorker(jobs);
  else startLocalSchedule(jobs);
}
