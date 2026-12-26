interface HasVideo {
  video: { can: { resume: boolean; jumpToChapter: boolean } };
}

/** Nobody has seen Drive start at a second on a phone, so there it only names the time. */
export function withoutDriveJumps<T extends HasVideo>(details: T): T {
  const { video } = details;
  // Only Drive jumps without knowing the place.
  if (video.can.resume || !video.can.jumpToChapter) return details;
  return {
    ...details,
    video: { ...video, can: { ...video.can, jumpToChapter: false } },
  };
}
