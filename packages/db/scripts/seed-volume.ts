import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";

import { PrismaClient } from "../prisma/generated/client";

config({
  path: path.resolve(import.meta.dirname, "../../../.env"),
  quiet: true,
});

const url = new URL(process.env.DATABASE_URL ?? "postgresql://unset/unset");
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
  console.error(`Refusing to seed non-local host "${url.hostname}"`);
  process.exit(1);
}

const size = (name: string, fallback: number) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
};

const STUDENTS = size("STUDENTS", 600);
const COURSES = size("COURSES", 12);
const CLASSES = size("CLASSES", 40);
const ASSIGNMENTS = size("ASSIGNMENTS", 15);
const MENTORS = size("MENTORS", 30);

// Everything is derived from hashes of the row keys, so reruns are identical.
const pct = (key: string) => `(abs(hashtext(${key})::bigint) % 100)`;
const NOW = "timestamp '2026-12-01 09:00:00'";
const ago = (days: string) => `(${NOW} - (${days}) * interval '1 day')`;

/** The last two courses and the last 5% of students and mentors are in org 2. */
const org = (n: string, total: number) =>
  `(case when ${n} > ${Math.max(1, Math.floor(total * 0.95))} then 2 else 1 end)`;
const courseOrg = (c: string) =>
  `(case when ${c} > ${Math.max(1, COURSES - 2)} then 2 else 1 end)`;
const ORG1_COURSES = Math.max(1, COURSES - 2);
const ORG1_MENTORS = Math.max(1, Math.floor(MENTORS * 0.95));

const TABLES = [
  "MessageReaction",
  "Message",
  "GroupMember",
  "ChatGroup",
  "Notification",
  "SubmissionTestRun",
  "SubmissionReview",
  "Point",
  "submission",
  "Attendance",
  "Attachment",
  "Response",
  "Doubt",
  "Class",
  "Video",
  "Folder",
  "EnrolledUsers",
  "BookMarks",
  "Notes",
  "Holidays",
  "Profile",
  "Course",
  "User",
  "Organization",
];

const statements: Array<[string, string]> = [
  ["clear", `truncate ${TABLES.map((t) => `"${t}"`).join(", ")} cascade`],
  [
    "organizations",
    `insert into "Organization" (id, "orgCode", name, status, "updatedAt")
     select 'org-' || n, 'VOL' || n, 'Volume Org ' || n, 'ACTIVE', ${NOW}
     from generate_series(1, 2) n`,
  ],
  [
    "staff",
    `insert into "User" (id, name, username, email, role, "organizationId", "lastSeen", "updatedAt")
     select 'instructor-' || n, 'Instructor ' || n, 'instructor-' || n, 'instructor-' || n || '@example.com',
       'INSTRUCTOR'::"Role", case when n = 8 then 'org-2' else 'org-1' end, ${ago("0")}, ${NOW}
     from generate_series(1, 8) n
     union all select 'admin-1', 'Admin 1', 'admin-1', 'admin-1@example.com', 'ADMIN', 'org-1', ${ago("1")}, ${NOW}
     union all select 'super-1', 'Super 1', 'super-1', 'super-1@example.com', 'SUPER_ADMIN', 'org-1', ${ago("1")}, ${NOW}
     union all
     select 'mentor-' || n, 'Mentor ' || n, 'mentor-' || n, 'mentor-' || n || '@example.com',
       'MENTOR', 'org-' || ${org("n", MENTORS)}, ${ago("n % 20")}, ${NOW}
     from generate_series(1, ${MENTORS}) n`,
  ],
  [
    "students",
    `insert into "User" (id, name, username, email, mobile, image, role, "organizationId", "lastSeen", "createdAt", "updatedAt")
     select 'student-' || n,
       (array['Asha','Ravi','Meera','Kiran','Divya','Arjun','Sana','Vikram','Nila','Omar'])[1 + n % 10] || ' ' ||
       (array['Rao','Iyer','Khan','Das','Patel','Nair','Singh','Reddy'])[1 + (n / 10) % 8] || ' ' || n,
       'student-' || n, 'student-' || n || '@example.com', '90000' || lpad(n::text, 5, '0'),
       'https://example.com/avatars/' || n || '.png', 'STUDENT', 'org-' || ${org("n", STUDENTS)},
       case when n % 12 = 0 then null else ${ago("n % 30")} - n * interval '1 second' end,
       ${ago("200 + n % 100")}, ${NOW}
     from generate_series(1, ${STUDENTS}) n`,
  ],
  [
    "profiles",
    `insert into "Profile" ("userId", skills, hobbies, experiences, "professionalProfiles", "updatedAt")
     select id, '{}', '{}', '{}',
       case when ${pct("id")} < 40
         then jsonb_build_object('leetcode', username, 'codeforces', case when ${pct("id || 'cf'")} < 50 then username else '' end)
         else '{}'::jsonb end, ${NOW}
     from "User" where role = 'STUDENT'`,
  ],
  [
    "courses",
    `insert into "Course" (id, "createdById", title, "isPublished", "startDate", "createdAt", "updatedAt")
     select 'course-' || c,
       case when ${courseOrg("c")} = 2 then 'instructor-8' when c <= ${Math.ceil(ORG1_COURSES / 2)} then 'instructor-1' else 'instructor-' || (2 + c % 6) end,
       'Course ' || lpad(c::text, 3, '0'), c % 9 <> 0, ${ago("250")}, ${ago("250 - c")}, ${NOW}
     from generate_series(1, ${COURSES}) c`,
  ],
  [
    "enrolments",
    `insert into "EnrolledUsers" (id, username, "mentorUsername", "courseId", "createdAt", "updatedAt")
     select 'enr-' || s.username || '-' || k, s.username,
       case when ${pct("s.username || k")} < 5 then null
         when s.org = 'org-2' then 'mentor-' || (${ORG1_MENTORS} + 1 + s.n % ${Math.max(1, MENTORS - ORG1_MENTORS)})
         else 'mentor-' || (1 + (s.n + k) % ${ORG1_MENTORS}) end,
       'course-' || case when s.org = 'org-2' then ${ORG1_COURSES} + 1 + k
         when k = 0 then 1 else 2 + (s.n * 7 + k * 11) % ${Math.max(1, ORG1_COURSES - 1)} end,
       ${ago("190 - k")}, ${NOW}
     from (select username, "organizationId" org, substring(username from 9)::int n from "User" where role = 'STUDENT') s
     cross join generate_series(0, 3) k
     where s.org = 'org-1' or k < ${Math.min(2, COURSES)}
     union all
     select 'enr2-student-' || n, 'student-' || n, 'mentor-' || (1 + (n + 9) % ${ORG1_MENTORS}), 'course-1', ${ago("180")}, ${NOW}
     from generate_series(50, ${Math.floor(STUDENTS * 0.9)}, 50) n
     union all
     select 'enr-loose-' || n, 'student-' || n, null, null, ${ago("170")}, ${NOW}
     from generate_series(20, ${Math.floor(STUDENTS * 0.9)}, 200) n
     union all
     select 'enr-mentor-' || n || '-' || k, 'mentor-' || n, null,
       'course-' || case when ${org("n", MENTORS)} = 2 then ${ORG1_COURSES} + 1 + k % 2 when k = 0 then 1
         else 2 + (n * 7 + k * 5) % ${Math.max(1, ORG1_COURSES - 1)} end, ${ago("200")}, ${NOW}
     from generate_series(1, ${MENTORS}) n cross join generate_series(0, 3) k
     where ${org("n", MENTORS)} = 1 or k < 2
     union all
     select 'enr-owner-' || c.id, u.username, null, c.id, c."createdAt", ${NOW}
     from "Course" c join "User" u on u.id = c."createdById"`,
  ],
  [
    "folders",
    `insert into "Folder" (id, title, "createdAt", "updatedAt")
     select 'folder-' || c || '-' || f, 'Module ' || f, ${ago("240 - f * 20")}, ${NOW}
     from generate_series(1, ${COURSES}) c cross join generate_series(0, ${Math.ceil(CLASSES / 20)}) f`,
  ],
  [
    "videos",
    `insert into "Video" (id, "videoLink", "videoType", "updatedAt")
     select 'video-' || c || '-' || k, 'https://example.com/v/' || c || '/' || k, 'YOUTUBE', ${NOW}
     from generate_series(1, ${COURSES}) c cross join generate_series(1, ${CLASSES}) k`,
  ],
  [
    "classes",
    `insert into "Class" (id, title, "courseId", "videoId", "folderId", "createdAt", "updatedAt")
     select 'class-' || c || '-' || k, 'Class ' || lpad(k::text, 3, '0'), 'course-' || c, 'video-' || c || '-' || k,
       case when k % 10 = 0 then null else 'folder-' || c || '-' || (k / 20) end,
       ${ago(`240 - k * 2`)} + c * interval '1 minute', ${ago("k % 60")} + c * interval '1 minute' + k * interval '1 second'
     from generate_series(1, ${COURSES}) c cross join generate_series(1, ${CLASSES}) k`,
  ],
  [
    "assignments",
    `insert into "Attachment" (id, title, details, "detailsJson", "attachmentType", "maxSubmissions", "classId", "courseId", "submissionMode", "sandboxTemplate", "dueDate", "createdAt", "updatedAt")
     select 'assignment-' || c || '-' || a, 'Assignment ' || lpad(a::text, 3, '0'), repeat('Build the page described below. ', 30),
       jsonb_build_object('type', 'doc', 'text', repeat('Build the page described below. ', 60)), 'ASSIGNMENT'::"attachmentType",
       case when a % 6 = 0 then 3 when a % 13 = 0 then null else 1 end,
       case when a % 11 = 0 then null else 'class-' || c || '-' || (1 + (a * 3) % ${CLASSES}) end,
       case when a % 14 = 0 then null else 'course-' || c end,
       (array['HTML_CSS_JS','SANDBOX','EXTERNAL_LINK','REACT']::"submissionMode"[])[1 + a % 4],
       case when a % 2 = 0 then repeat('template ', 600) end,
       case when a % 5 = 0 then null else ${ago("180 - a * 8")} end,
       ${ago("200 - a * 7")} + c * interval '1 minute', ${ago("a % 40")} + c * interval '1 minute'
     from generate_series(1, ${COURSES}) c cross join generate_series(1, ${ASSIGNMENTS}) a
     union all
     select 'link-' || c || '-' || a, 'Reference ' || a, null, null, 'OTHERS', 1, 'class-' || c || '-' || a, 'course-' || c,
       'HTML_CSS_JS', null, null, ${ago("150")}, ${NOW}
     from generate_series(1, ${COURSES}) c cross join generate_series(1, ${Math.min(5, CLASSES)}) a`,
  ],
  [
    "submissions",
    `insert into submission (id, "enrolledUserId", "attachmentId", data, status, "submissionDate", "submissionLink", "overallFeedback", "createdAt", "updatedAt")
     select 'sub-' || e.id || '-' || a.id || '-' || t, e.id, a.id,
       case when ${pct("e.id || a.id || 'd'")} < 20 then jsonb_build_object('index.html', repeat('<div>row</div>', 40)) end,
       case when ${pct("e.id || a.id || t || 's'")} < 6 then 'IN_PROGRESS' else 'SUBMITTED' end::"SubmissionStatus",
       a."createdAt" + (abs(hashtext(e.id || a.id || t)::bigint) % 1000000) * interval '1 second',
       case when a."submissionMode" = 'EXTERNAL_LINK' then 'https://example.com/work' end,
       case when ${pct("e.id || a.id || 'f'")} < 15 then 'Good work overall.' end,
       a."createdAt" + interval '1 day', ${NOW}
     from "EnrolledUsers" e
     join "User" u on u.username = e.username and u.role = 'STUDENT'
     join "Attachment" a on a."attachmentType" = 'ASSIGNMENT'
       and split_part(a.id, '-', 2) = split_part(e."courseId", '-', 2)
     cross join generate_series(1, 2) t
     where ${pct("e.id || a.id")} < 70 and (t = 1 or (a."maxSubmissions" = 3 and ${pct("e.id || a.id || 'm'")} < 30))`,
  ],
  [
    "points",
    `insert into "Point" (id, category, score, "submissionId", "createdAt", "updatedAt")
     select 'pt-' || s.id || '-' || c.category, c.category::"pointCategory",
       abs(hashtext(s.id || c.category)::bigint) % 11, s.id, s."submissionDate" + interval '3 days', ${NOW}
     from submission s
     cross join (values ('RESPOSIVENESS', 0), ('STYLING', 1), ('OTHER', 2)) c(category, i)
     where ${pct("s.id || 'e'")} < 70 and ${pct("s.id || c.category || 'x'")} < 60`,
  ],
  [
    "test runs",
    `insert into "SubmissionTestRun" (id, "submissionId", "assignmentId", status, "jestReport", "createdAt", "updatedAt")
     select 'run-' || s.id || '-' || t, s.id, s."attachmentId",
       (array['PASSED','FAILED','ERROR','QUEUED']::"SubmissionTestRunStatus"[])[1 + abs(hashtext(s.id || t)::bigint) % 4],
       jsonb_build_object('output', repeat('ok test ', 150)), s."submissionDate" + t * interval '1 hour', ${NOW}
     from submission s join "Attachment" a on a.id = s."attachmentId" and a."submissionMode" = 'SANDBOX'
     cross join generate_series(1, 2) t
     where ${pct("s.id || t || 'r'")} < 40`,
  ],
  [
    "attendance",
    `insert into "Attendance" (id, username, "classId", "attendedDuration", attended, data, "createdAt", "updatedAt")
     select 'att-' || e.username || '-' || c.id, e.username, c.id, abs(hashtext(e.username || c.id)::bigint) % 120,
       ${pct("e.username || c.id || 'a'")} < 80,
       array[jsonb_build_object('JoinTime', '09:00', 'LeaveTime', '10:30')], c."createdAt" + interval '3 hours', ${NOW}
     from (select distinct e.username, e."courseId" from "EnrolledUsers" e
       join "User" u on u.username = e.username and u.role = 'STUDENT') e
     join "Class" c on c."courseId" = e."courseId"
     where split_part(c.id, '-', 3)::int % 8 <> 0 and ${pct("e.username || c.id")} < 45`,
  ],
  [
    "chat groups",
    `insert into "ChatGroup" (id, name, type, "courseId", "organizationId", "createdById", "createdAt", "updatedAt")
     select 'group-' || c.id, c.title, 'COURSE'::"GroupType", c.id, u."organizationId", c."createdById", c."createdAt", c."createdAt"
     from "Course" c join "User" u on u.id = c."createdById"
     union all
     select 'dm-' || n, 'DM', 'DIRECT', null, 'org-1', 'student-1', ${ago("40")}, ${ago("n % 40")} + n * interval '1 second'
     from generate_series(2, ${Math.min(41, STUDENTS)}) n`,
  ],
  [
    "chat members",
    `insert into "GroupMember" (id, "groupId", "userId", role, "lastReadAt")
     select distinct on (e."courseId", u.id) 'gm-' || e."courseId" || '-' || u.id, 'group-' || e."courseId", u.id,
       case when u.role = 'INSTRUCTOR' then 'ADMIN' else 'MEMBER' end::"MemberRole",
       case when ${pct("u.id || 'l'")} < 20 then null else ${ago("5")} end
     from "EnrolledUsers" e join "User" u on u.username = e.username where e."courseId" is not null
     union all
     select 'gm-dm-' || n || '-' || x, 'dm-' || n, x, 'MEMBER', ${ago("3")}
     from generate_series(2, ${Math.min(41, STUDENTS)}) n cross join lateral (values ('student-1'), ('student-' || n)) v(x)`,
  ],
  [
    "messages",
    `insert into "Message" (id, "groupId", "senderId", content, "isPinned", "deletedAt", "createdAt", "updatedAt")
     select 'msg-' || g.id || '-' || lpad(k::text, 6, '0'), g.id, coalesce(m."userId", g."createdById"),
       'Message ' || k || ' ' || repeat('some chat text ', 5), k % 250 = 0, case when k % 40 = 0 then ${NOW} end,
       ${ago("60")} + k * (interval '60 days' / g.n), ${NOW}
     from (select *, case when id = 'group-course-1' then 5000 when type = 'COURSE' then 500 else 50 end n from "ChatGroup") g
     cross join lateral generate_series(1, g.n) k
     left join lateral (select 'student-' || (1 + abs(hashtext(g.id || k)::bigint) % ${Math.floor(STUDENTS * 0.9)}) "userId" where g.type = 'COURSE') m on true`,
  ],
  [
    "notifications",
    `insert into "Notification" (id, "intendedForId", "causedById", "eventType", message, "readAt", "createdAt", "updatedAt")
     select 'ntf-' || u.id || '-' || k, u.id, 'instructor-1', 'CLASS_CREATED', 'New class ' || k,
       case when k % 3 = 0 then null else ${NOW} end, ${ago("k")} + k * interval '1 second', ${NOW}
     from "User" u cross join generate_series(1, case when u.id in ('student-1', 'mentor-1', 'instructor-1') then 1000 else 40 end) k`,
  ],
  [
    "notes and bookmarks",
    `with n as (
       insert into "Notes" (id, "userId", category, "objectId", description, tags, "createdAt", "updatedAt")
       select 'note-' || k, 'student-1', 'CLASS', 'class-1-' || k, repeat('note text ', 50), '{}', ${ago("k")}, ${ago("k")}
       from generate_series(1, ${CLASSES}) k returning 1)
     insert into "BookMarks" (id, "userId", category, "objectId", "createdAt", "updatedAt")
     select 'bm-' || k, 'student-1', 'CLASS', 'class-1-' || k, ${ago("k")}, ${ago("k")}
     from generate_series(1, ${CLASSES}) k`,
  ],
  [
    "holidays",
    `insert into "Holidays" (id, reason, "startDate", "endDate")
     select 'holiday-' || k, 'Holiday ' || k, ${ago("k * 15")}, ${ago("k * 15 - 1")} from generate_series(1, 12) k`,
  ],
  ["analyze", "analyze"],
];

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url.toString() }),
});

try {
  const database = url.pathname.slice(1);
  if (!process.argv.includes(`--confirm=${database}`)) {
    console.error(
      `This replaces all data in "${database}". Rerun with --confirm=${database}`,
    );
    process.exitCode = 1;
  } else {
    for (const [label, sql] of statements) {
      const start = performance.now();
      const rows = await prisma.$executeRawUnsafe(sql);
      console.log(
        `${label.padEnd(20)} ${String(rows).padStart(8)} rows  ${Math.round(performance.now() - start)} ms`,
      );
    }
  }
} finally {
  await prisma.$disconnect();
}
