export type LiveStatus = "upcoming" | "live" | "ended";

export function getLiveStatus(
  startTime: Date | null,
  endTime: Date | null,
  now = new Date(),
): LiveStatus {
  if (!startTime || !endTime) return "upcoming";
  if (now < new Date(startTime)) return "upcoming";
  return now <= new Date(endTime) ? "live" : "ended";
}

/** The banner gives way to the recording once the class has ended. */
export function showsLiveBanner(
  liveClass: {
    classType: string;
    startTime: Date | null;
    endTime: Date | null;
  },
  hasRecording: boolean,
  now = new Date(),
) {
  if (liveClass.classType !== "LIVE") return false;
  const status = getLiveStatus(liveClass.startTime, liveClass.endTime, now);
  return status !== "ended" || !hasRecording;
}
