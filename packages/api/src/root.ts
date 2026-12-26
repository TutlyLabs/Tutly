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
import { codingPlatformsRouter } from "./routers/codingPlatforms";
import { collegeRouter } from "./routers/college";
import { collegeNoticesRouter } from "./routers/collegeNotices";
import { coursesRouter } from "./routers/courses";
import { dashboardRouter } from "./routers/dashboard";
import { deviceTokensRouter } from "./routers/deviceTokens";
import { doubtsRouter } from "./routers/doubts";
import { draftsRouter } from "./routers/drafts";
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
import { homeRouter } from "./routers/home";
import { leagueRouter } from "./routers/league";
import { markingRouter } from "./routers/marking";
import { marksRouter } from "./routers/marks";
import { menuRouter } from "./routers/menu";
import { messageReportsRouter } from "./routers/messageReports";
import { notesRouter } from "./routers/notes";
import { notificationsRouter } from "./routers/notifications";
import { notificationSettingsRouter } from "./routers/notificationSettings";
import { oauthRouter } from "./routers/oauth";
import { ownCoursesRouter } from "./routers/ownCourses";
import { peopleRouter } from "./routers/people";
import { plannerRouter } from "./routers/planner";
import { pointsRouter } from "./routers/points";
import { portfolioRouter } from "./routers/portfolio";
import { profileRouter } from "./routers/profile";
import { reportRouter } from "./routers/report";
import { reportsRouter } from "./routers/reports";
import { reviewsRouter } from "./routers/reviews";
import { roomsRouter } from "./routers/rooms";
import { sandboxRouter } from "./routers/sandbox";
import { savedRouter } from "./routers/saved";
import { scheduleRouter } from "./routers/schedule";
import { searchRouter } from "./routers/search";
import { serviceConnectionsRouter } from "./routers/serviceConnections";
import { staffCoursesRouter } from "./routers/staffCourses";
import { staffWorkRouter } from "./routers/staffWork";
import { statisticsRouter } from "./routers/statistics";
import { studentCourseRouter } from "./routers/studentCourse";
import { studentWorkRouter } from "./routers/studentWork";
import { submissionRouter } from "./routers/submission";
import { superAdminRouter } from "./routers/superAdmin";
import { testRunsRouter } from "./routers/testRuns";
import { userImportsRouter } from "./routers/userImports";
import { usersRouter } from "./routers/users";
import { videosRouter } from "./routers/videos";
import { vscodeRouter } from "./routers/vscode";
import { createCallerFactory, createTRPCRouter } from "./trpc";

export const appRouter = createTRPCRouter({
  agent: agentRouter,
  superAdmin: superAdminRouter,
  aiQuery: aiQueryRouter,
  chat: chatRouter,
  collegeNotices: collegeNoticesRouter,
  messageReports: messageReportsRouter,
  assignments: assignmentsRouter,
  attachments: attachmentsRouter,
  attendances: attendanceRouter,
  bookmarks: bookmarksRouter,
  certificates: certificatesRouter,
  classes: classesRouter,
  classPage: classPageRouter,
  codingPlatforms: codingPlatformsRouter,
  college: collegeRouter,
  courses: coursesRouter,
  dashboard: dashboardRouter,
  marking: markingRouter,
  marks: marksRouter,
  menu: menuRouter,
  studentCourse: studentCourseRouter,
  studentWork: studentWorkRouter,
  deviceTokens: deviceTokensRouter,
  doubts: doubtsRouter,
  drafts: draftsRouter,
  drive: driveRouter,
  engagement: engagementRouter,
  featureFlags: featureFlagsRouter,
  features: featuresRouter,
  fileupload: fileUploadRouter,
  folders: foldersRouter,
  gemini: geminiRouter,
  glimpse: glimpseRouter,
  leaderboard: leaderboardRouter,
  holidays: holidaysRouter,
  league: leagueRouter,
  home: homeRouter,
  notes: notesRouter,
  notifications: notificationsRouter,
  notificationSettings: notificationSettingsRouter,
  oauth: oauthRouter,
  ownCourses: ownCoursesRouter,
  rooms: roomsRouter,
  people: peopleRouter,
  planner: plannerRouter,
  points: pointsRouter,
  portfolio: portfolioRouter,
  profile: profileRouter,
  report: reportRouter,
  reports: reportsRouter,
  reviews: reviewsRouter,
  sandbox: sandboxRouter,
  saved: savedRouter,
  schedule: scheduleRouter,
  search: searchRouter,
  serviceConnections: serviceConnectionsRouter,
  staffCourses: staffCoursesRouter,
  staffWork: staffWorkRouter,
  statistics: statisticsRouter,
  submissions: submissionRouter,
  testRuns: testRunsRouter,
  userImports: userImportsRouter,
  users: usersRouter,
  videos: videosRouter,
  vscode: vscodeRouter,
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
