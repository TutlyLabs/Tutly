import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";
import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

import type { Classroom } from "./harness/factories";
import type { Answer, Known, Procedure } from "./harness/procedures";
import type { Api } from "./harness/session";
import { askEverything } from "./harness/assistant";
import { createWorld } from "./harness/engagement";
import {
  createClass,
  createClassroom,
  createCourse,
  createUser,
  enroll,
} from "./harness/factories";
import { useFeatureSwitches } from "./harness/feature-switches";
import {
  asksFor,
  call,
  hasChanged,
  inputFor,
  procedures,
} from "./harness/procedures";
import { as } from "./harness/session";

/**
 * A course that students make for themselves is private. This walks through
 * every procedure of the API, so one that is written later is checked as well.
 */

/** Asked with an id they know nothing about; none of them reads courses. */
const ABOUT_OTHER_THINGS = new Set([
  // One chat, for its members.
  "chat.getGroupInfo",
  "chat.getMembers",
  "chat.getMessages",
  "chat.getNewMessages",
  "chat.getPinnedMessages",
  "chat.search",
  // One notice of the college.
  "collegeNotices.notYet",
  "collegeNotices.one",
  "messageReports.judges",
  // The key somebody added for an own account.
  "aiQuery.getAvailableModels",
  // One hand-in, project, import, workspace or link.
  "drafts.shared",
  "portfolio.handInProject",
  "portfolio.run",
  "submissions.getSubmissionForPlayground",
  "testRuns.getForSubmission",
  "userImports.status",
  "vscode.resolveConfig",
  "ownCourses.get",
  "ownCourses.shared",
  "planner.shared",
]);

/** The ids of a course, a class and a video, by the names they are asked with. */
const IDS = ["id", "courseId", "classId", "videoId", "objectId"];
const LISTS = ["courseIds", "intoCourseIds", "classIds"];

const queries = procedures.filter(({ type }) => type === "query");
const TITLE = "Zither from the beginning";
const DEPARTMENT = "Physics";
const NEW_WITH_EVERY_CALL =
  /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d{4}-\d\d-\d\dT[\d:.]+Z/g;

useFeatureSwitches("shared");

let room: Classroom;
let apis: Record<string, Api>;
let owner: Api;
/** Everything a caller could know, one set for each meaning of "id". */
let college: Known[];

beforeAll(async () => {
  room = await createClassroom();
  const { organization, course, cls, assignment, student, mentor } = room;
  const [admin, superAdmin] = await Promise.all([
    createUser(organization, { role: "ADMIN" }),
    createUser(null, { role: "SUPER_ADMIN" }),
  ]);
  const { switchOn } = await createWorld();
  await switchOn([...ENGAGEMENT_FEATURES], { courseId: course.id });
  const people = {
    instructor: room.instructor,
    mentor,
    admin,
    superAdmin,
    classmate: room.classmate,
  };
  apis = Object.fromEntries(
    await Promise.all(
      Object.entries(people).map(async ([name, user]) => [
        name,
        await as(user, { isUnlimited: true }),
      ]),
    ),
  ) as Record<string, Api>;
  owner = await as(student, { isUnlimited: true });

  // A department needs two courses.
  const second = await createCourse(room.instructor);
  await db.course.updateMany({
    where: { id: { in: [course.id, second.id] } },
    data: { department: DEPARTMENT },
  });

  const known = {
    department: DEPARTMENT,
    courseId: course.id,
    fromCourseId: course.id,
    intoCourseIds: [second.id],
    classId: cls.id,
    videoId: cls.videoId,
    assignmentId: assignment.id,
    attachmentId: assignment.id,
    organizationId: organization.id,
    orgId: organization.id,
    userId: student.id,
    studentId: student.id,
    username: student.username,
    studentUsername: student.username,
    mentorUsername: mentor.username,
    from: new Date("2026-01-01"),
    to: new Date("2027-12-31"),
    weekKey: "2026-12-14",
    // What somebody would look for.
    query: TITLE,
    search: TITLE,
    q: TITLE,
  };
  college = [course, cls, assignment, organization, student].map(({ id }) => ({
    ...known,
    id,
  }));
  // The group of a mentor is asked for by name.
  college.push({ ...known, id: course.id, username: mentor.username });
  // Some ask for a name under "userId".
  college.push({ ...known, id: course.id, userId: student.username });
});

const inputsOf = (procedure: Procedure) => {
  const inputs = college.map((known) => inputFor(procedure, known));
  const texts = inputs.map((input) => JSON.stringify(input));
  return inputs.filter((_, index) => texts.indexOf(texts[index]) === index);
};

type Walk = Map<string, Answer>;

/** The answers of every query to every person, by "person procedure number". */
async function walk(through = queries): Promise<Walk> {
  const answers: Walk = new Map();
  await Promise.all(
    Object.entries(apis).map(async ([name, api]) => {
      for (const procedure of through)
        for (const [index, input] of inputsOf(procedure).entries())
          answers.set(
            `${name} ${procedure.path} ${index}`,
            await call(api, procedure, input),
          );
    }),
  );
  return answers;
}

const changed = (first: Walk, second: Walk, after: Walk) => [
  ...new Set(
    [...after]
      .filter(([key, answer]) =>
        hasChanged(first.get(key), second.get(key), answer),
      )
      .map(([key]) => key.split(" ").slice(0, 2).join(" ")),
  ),
];

/** What the owner has pages for; these would change or end the course. */
const WITH_A_PAGE = new Set([
  "ownCourses.change",
  "ownCourses.remove",
  "ownCourses.stopSharing",
]);

/** Everything else its owner could write by calling the API without a page. */
async function writeEverything(ids: Record<string, string>) {
  const { courseId, classId, videoId } = ids;
  const writes = procedures.filter(
    (one) =>
      one.type === "mutation" &&
      !WITH_A_PAGE.has(one.path) &&
      asksFor(one, [...IDS, ...LISTS]),
  );
  const taken: string[] = [];
  for (const procedure of writes)
    for (const id of [courseId, classId, videoId]) {
      const input = inputFor(procedure, {
        ...ids,
        id,
        objectId: classId,
        courseIds: [courseId],
        intoCourseIds: [courseId],
        classIds: [classId],
        category: "CLASS",
      });
      const { kind } = await call(owner, procedure, input);
      if (kind === "GIVEN") taken.push(procedure.path);
      if (!asksFor(procedure, ["id"])) break;
    }
  return [...new Set(taken)].sort();
}

async function makePersonal() {
  const { id } = await owner.ownCourses.create({
    title: TITLE,
    madeBy: null,
    perWeek: 3,
    classes: ["aaaaaaaaaaa", "bbbbbbbbbbb"].map((video) => ({
      link: `https://youtu.be/${video}`,
      title: TITLE,
    })),
  });
  const [cls] = await db.class.findMany({
    where: { courseId: id },
    orderBy: { createdAt: "asc" },
  });
  const { id: classId, videoId } = cls!;
  const ids = { courseId: id, classId, videoId };
  const taken = await writeEverything(ids);
  await owner.classPage.open({ classId });
  await owner.videos.saveProgress({ videoId, positionSec: 30 });
  await owner.classPage.setDone({ classId, done: true });
  await owner.notes.updateNote({
    objectId: classId,
    category: "CLASS",
    description: TITLE,
    tags: [],
  });
  await owner.ownCourses.share({ courseId: id });
  // Refused by the API, and still nobody would see it.
  const userId = room.student.id;
  await db.doubt.create({
    data: {
      title: TITLE,
      userId,
      courseId: id,
      classId,
      response: { create: { description: TITLE, userId } },
    },
  });
  return { ...ids, taken };
}

/** The same words for both; a new row has its own id and time. */
const told = (answer: Answer) =>
  JSON.stringify(answer).replace(NEW_WITH_EVERY_CALL, "NEW");

/** A course of the college with the same things in it. */
async function makeControl() {
  const course = await createCourse(room.instructor, { title: TITLE });
  const cls = await createClass(course, { title: TITLE });
  await enroll(room.student, course, room.mentor);
  await enroll(room.classmate, course, room.mentor);
  const question = await owner.doubts.ask({ classId: cls.id, text: TITLE });
  await apis.instructor!.doubts.answer({
    questionId: question.id,
    text: TITLE,
  });
  return { courseId: course.id, classId: cls.id };
}

describe("a personal course", () => {
  it("changes nothing that anybody else can see", async () => {
    const empty = await walk();

    await makeControl();
    const first = await walk();
    expect(changed(empty, empty, first).length).toBeGreaterThan(30);

    const second = await walk();
    await makePersonal();
    expect(changed(first, second, await walk())).toEqual([]);

    const answered = new Set(
      [...second]
        .filter(([, { kind }]) => kind === "GIVEN")
        .map(([key]) => key.split(" ")[1]),
    );
    const unchecked = queries
      .map(({ path }) => path)
      .filter((path) => !answered.has(path) && !ABOUT_OTHER_THINGS.has(path));
    expect(unchecked, "add what these ask for to `known`").toEqual([]);
  }, 180_000);

  it("is in no answer of the assistant of the college", async () => {
    const ask = () => askEverything(room.organization.id);
    const empty = await ask();
    await makeControl();
    const first = await ask();
    // The control: the same course would be seen in each of these ways.
    expect(changed(empty, empty, first)).toEqual(
      expect.arrayContaining([
        "course itself",
        "class itself",
        "user course",
        "course classes",
        "class course",
        "enrolledUsers course",
        "doubt course",
        "response doubt",
      ]),
    );
    const second = await ask();
    await makePersonal();
    expect(changed(first, second, await ask())).toEqual([]);
  }, 180_000);

  it("is in no answer of a tool for programs, whatever it is asked with", async () => {
    const tools = procedures.filter(({ path }) => path.startsWith("agent."));
    const lists = tools.filter(
      (tool) =>
        tool.type === "query" && !asksFor(tool, [...IDS, "assignmentId"]),
    );
    const empty = await walk(lists);
    const control = await makeControl();
    const first = await walk(lists);
    const noticed = changed(empty, empty, first).map(
      (one) => one.split(" ")[1],
    );
    expect(new Set(noticed)).toEqual(new Set(lists.map(({ path }) => path)));
    const second = await walk(lists);
    const personal = await makePersonal();
    expect(changed(first, second, await walk(lists))).toEqual([]);

    // Each write only says what it would do.
    const none = { courseId: randomUUID(), classId: randomUUID() };
    const known = { dryRun: true, title: TITLE };
    const unnoticed: string[] = [];
    const tellsApart: string[] = [];
    for (const tool of tools.filter((one) =>
      asksFor(one, ["courseId", "classId"]),
    )) {
      let isNoticed = false;
      for (const [name, api] of Object.entries(apis)) {
        const [own, nothing, real] = await Promise.all(
          [personal, none, control].map(async ({ courseId, classId }) =>
            told(
              await call(
                api,
                tool,
                inputFor(tool, { ...known, courseId, classId }),
              ),
            ),
          ),
        );
        if (own !== nothing)
          tellsApart.push(`${name} ${tool.path} ${own} / ${nothing}`);
        isNoticed ||= real !== nothing;
      }
      if (!isNoticed) unnoticed.push(tool.path);
    }
    expect(unnoticed, "the walk has to see a course of the college").toEqual(
      [],
    );
    expect(tellsApart).toEqual([]);
  }, 180_000);

  it("does not exist for anybody who knows its ids", async () => {
    const { courseId, classId, videoId, taken } = await makePersonal();
    // What belongs to the owner alone works. A question needs somebody else.
    expect(taken).toEqual(
      expect.arrayContaining(["bookmarks.toggleBookmark", "notes.updateNote"]),
    );
    const ask = (id: string) => owner.doubts.ask({ classId: id, text: TITLE });
    const refusal = { code: "NOT_FOUND", message: "Class not found" };
    await expect(ask(classId)).rejects.toMatchObject(refusal);
    await expect(ask(randomUUID())).rejects.toMatchObject(refusal);
    const real = { courseId, classId, videoId };
    const none = {
      courseId: randomUUID(),
      classId: randomUUID(),
      videoId: randomUUID(),
    };
    const knownOf = (ids: typeof real, id: string): Known => ({
      ...ids,
      id,
      objectId: ids.classId,
      courseIds: [ids.courseId],
      intoCourseIds: [ids.courseId],
      classIds: [ids.classId],
    });
    const asked = procedures.filter((one) => asksFor(one, [...IDS, ...LISTS]));
    const tellsApart = await Promise.all(
      Object.entries(apis).map(async ([name, api]) => {
        const found: string[] = [];
        for (const procedure of asked)
          for (const key of ["courseId", "classId", "videoId"] as const) {
            const answers = [];
            for (const ids of [real, none]) {
              const input = inputFor(procedure, knownOf(ids, ids[key]));
              answers.push(told(await call(api, procedure, input)));
            }
            if (answers[0] !== answers[1])
              found.push(`${name} ${procedure.path} ${answers.join(" / ")}`);
            if (!asksFor(procedure, ["id"])) break;
          }
        return found;
      }),
    );
    expect(tellsApart.flat()).toEqual([]);
    // Nobody has changed or removed it either.
    const page = await owner.ownCourses.get({ courseId });
    expect(page).toMatchObject({ title: TITLE, notes: [{ text: TITLE }] });
    expect(page.classes.map(({ title }) => title)).toEqual([TITLE, TITLE]);
  }, 180_000);
});
