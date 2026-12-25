import { achievementsRouter } from "./routers/achievements";
import { agentRouter } from "./routers/agent";
import { aiQueryRouter } from "./routers/aiQuery";
import { assignmentsRouter } from "./routers/assignments";
import { attachmentsRouter } from "./routers/attachments";
import { attendanceRouter } from "./routers/attendance";
import { bookmarksRouter } from "./routers/bookmarks";
import { certificatesRouter } from "./routers/certificates";
import { chatRouter } from "./routers/chat";
import { classesRouter } from "./routers/classes";
import { classPageRouter } from "./routers/classPage";
import { classQuestionsRouter } from "./routers/classQuestions";
import { codingPlatformsRouter } from "./routers/codingPlatforms";
import { contestsRouter } from "./routers/contests";
import { coursesRouter } from "./routers/courses";
import { dashboardRouter } from "./routers/dashboard";
import { deviceTokensRouter } from "./routers/deviceTokens";
import { doubtsRouter } from "./routers/doubts";
import { driveRouter } from "./routers/drive";
import { engagementRouter } from "./routers/engagement";
import { featureFlagsRouter } from "./routers/featureFlags";
import { featuresRouter } from "./routers/features";
import { fileUploadRouter } from "./routers/fileupload";
import { foldersRouter } from "./routers/folders";
import { geminiRouter } from "./routers/gemini";
import { leaderboardRouter } from "./routers/getLeaderboard";
import { glimpseRouter } from "./routers/glimpse";
import { holidaysRouter } from "./routers/holidays";
import { leagueRouter } from "./routers/league";
import { liveRouter } from "./routers/live";
import { mentorDeskRouter } from "./routers/mentorDesk";
import { notesRouter } from "./routers/notes";
import { notificationsRouter } from "./routers/notifications";
import { oauthRouter } from "./routers/oauth";
import { pointsRouter } from "./routers/points";
import { questionsRouter } from "./routers/questions";
import { recapRouter } from "./routers/recap";
import { reportRouter } from "./routers/report";
import { reviewsRouter } from "./routers/reviews";
import { revisionRouter } from "./routers/revision";
import { sandboxRouter } from "./routers/sandbox";
import { scheduleRouter } from "./routers/schedule";
import { searchRouter } from "./routers/search";
import { serviceConnectionsRouter } from "./routers/serviceConnections";
import { statisticsRouter } from "./routers/statistics";
import { submissionRouter } from "./routers/submission";
import { superAdminRouter } from "./routers/superAdmin";
import { testRunsRouter } from "./routers/testRuns";
import { todayRouter } from "./routers/today";
import { transcriptsRouter } from "./routers/transcripts";
import { usersRouter } from "./routers/users";
import { videosRouter } from "./routers/videos";
import { vscodeRouter } from "./routers/vscode";
import { createCallerFactory, createTRPCRouter } from "./trpc";

export const appRouter = createTRPCRouter({
  agent: agentRouter,
  superAdmin: superAdminRouter,
  aiQuery: aiQueryRouter,
  chat: chatRouter,
  assignments: assignmentsRouter,
  attachments: attachmentsRouter,
  attendances: attendanceRouter,
  bookmarks: bookmarksRouter,
  certificates: certificatesRouter,
  classes: classesRouter,
  codingPlatforms: codingPlatformsRouter,
  courses: coursesRouter,
  dashboard: dashboardRouter,
  deviceTokens: deviceTokensRouter,
  doubts: doubtsRouter,
  drive: driveRouter,
  featureFlags: featureFlagsRouter,
  fileupload: fileUploadRouter,
  folders: foldersRouter,
  gemini: geminiRouter,
  glimpse: glimpseRouter,
  leaderboard: leaderboardRouter,
  holidays: holidaysRouter,
  notes: notesRouter,
  notifications: notificationsRouter,
  oauth: oauthRouter,
  points: pointsRouter,
  report: reportRouter,
  reviews: reviewsRouter,
  sandbox: sandboxRouter,
  schedule: scheduleRouter,
  search: searchRouter,
  serviceConnections: serviceConnectionsRouter,
  statistics: statisticsRouter,
  submissions: submissionRouter,
  testRuns: testRunsRouter,
  users: usersRouter,
  videos: videosRouter,
  vscode: vscodeRouter,

  // Engagement. Everything here is behind a flag that is off by default.
  achievements: achievementsRouter,
  classPage: classPageRouter,
  classQuestions: classQuestionsRouter,
  contests: contestsRouter,
  engagement: engagementRouter,
  features: featuresRouter,
  league: leagueRouter,
  live: liveRouter,
  mentorDesk: mentorDeskRouter,
  questions: questionsRouter,
  recap: recapRouter,
  revision: revisionRouter,
  today: todayRouter,
  transcripts: transcriptsRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
