/** Off until switched on for a course or an organisation. */
export const ENGAGEMENT_FEATURES = [
  "engagement.points",
  /** Off: an open class still counts for the streak but earns nothing. */
  "engagement.classOpenPoints",
  "engagement.streak",
  "engagement.comeback",
  "engagement.league",
  "engagement.groupBoards",
  "engagement.badges",
  "engagement.playgroundDrafts",
] as const;

export type EngagementFeature = (typeof ENGAGEMENT_FEATURES)[number];
