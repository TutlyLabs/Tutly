/** Flag keys. All are off until switched on for an organisation or a course. */
export const ENGAGEMENT_FEATURES = [
  "engagement.points",
  /** Off: an open class still counts for the streak but earns nothing. */
  "engagement.classOpenPoints",
  "engagement.streak",
  "engagement.comeback",
  "engagement.today",
  "engagement.examPlan",
  "engagement.league",
  "engagement.groupBoards",
  "engagement.attendanceSummary",
  "engagement.classPage",
  "engagement.chapters",
  "engagement.transcripts",
  "engagement.classQuestions",
  "engagement.liveClass",
  "engagement.livePolls",
  "engagement.livePresence",
  "engagement.recap",
  "engagement.mentorDesk",
  "engagement.courseHealth",
  "engagement.badges",
  "engagement.looks",
  "engagement.profilePins",
  "engagement.certificates",
] as const;

export type EngagementFeature = (typeof ENGAGEMENT_FEATURES)[number];
