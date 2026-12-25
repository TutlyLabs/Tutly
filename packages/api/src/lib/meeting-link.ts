/** The link to join a live class, which is never its recording. */
export function isMeetingLink(
  liveClass: { classType: string; meetingUrl?: string | null },
  link: string | null | undefined,
) {
  const value = link?.trim();
  return (
    liveClass.classType === "LIVE" &&
    !!value &&
    value === liveClass.meetingUrl?.trim()
  );
}
