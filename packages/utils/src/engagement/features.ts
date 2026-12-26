/** Off until switched on for a course or an organisation. */
export const ENGAGEMENT_FEATURES = [
  "engagement.points",
  /** Off: an open class still counts for the streak but earns nothing. */
  "engagement.classOpenPoints",
  "engagement.streak",
  "engagement.comeback",
  "engagement.league",
  "engagement.badges",
  "engagement.playgroundDrafts",
] as const;

export type EngagementFeature = (typeof ENGAGEMENT_FEATURES)[number];

/** What instructors switch for their course. The rest follows or is for later. */
export const COURSE_SWITCHES = [
  "engagement.league",
  "engagement.streak",
  "engagement.badges",
  "engagement.playgroundDrafts",
] as const satisfies readonly EngagementFeature[];

export type CourseSwitch = (typeof COURSE_SWITCHES)[number];

/** A league and the levels say nothing without points. */
export const FEATURE_NEEDS: Partial<
  Record<EngagementFeature, readonly EngagementFeature[]>
> = {
  "engagement.league": ["engagement.points"],
  "engagement.badges": ["engagement.points"],
};
