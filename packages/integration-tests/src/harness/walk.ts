import { db } from "@tutly/db";
import { ENGAGEMENT_FEATURES } from "@tutly/utils/engagement";

import type { Classroom } from "./factories";
import type { Answer, Known, Procedure } from "./procedures";
import type { Api } from "./session";
import { createWorld } from "./engagement";
import { createCourse, createUser } from "./factories";
import { call, hasChanged, inputFor, procedures } from "./procedures";
import { as } from "./session";

/*
 * Asks every query of the API as every kind of person, so that something
 * private can be compared before and after it exists.
 */

const DEPARTMENT = "Physics";
const NEW_WITH_EVERY_CALL =
  /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d{4}-\d\d-\d\dT[\d:.]+Z/g;

export const queries = procedures.filter(({ type }) => type === "query");

/** By "person procedure number". */
export type Walk = Map<string, Answer>;

/** People of the college around `room.student`, and all they could ask. */
export async function createWalk(room: Classroom, title: string) {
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
  const apis = Object.fromEntries(
    await Promise.all(
      Object.entries(people).map(async ([name, user]) => [
        name,
        await as(user, { isUnlimited: true }),
      ]),
    ),
  ) as Record<string, Api>;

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
    query: title,
    search: title,
    q: title,
  };
  /** One set for each meaning of "id". */
  const college: Known[] = [
    ...[course, cls, assignment, organization, student].map(({ id }) => ({
      ...known,
      id,
    })),
    // The group of a mentor is asked for by name.
    { ...known, id: course.id, username: mentor.username },
    // Some ask for a name under "userId".
    { ...known, id: course.id, userId: student.username },
  ];

  const inputsOf = (procedure: Procedure) => {
    const inputs = college.map((one) => inputFor(procedure, one));
    const texts = inputs.map((input) => JSON.stringify(input));
    return inputs.filter((_, index) => texts.indexOf(texts[index]) === index);
  };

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
  return { apis, walk, admin };
}

/** What is different after, where the first two walks were the same. */
export const changed = (first: Walk, second: Walk, after: Walk) => [
  ...new Set(
    [...after]
      .filter(([key, answer]) =>
        hasChanged(first.get(key), second.get(key), answer),
      )
      .map(([key]) => key.split(" ").slice(0, 2).join(" ")),
  ),
];

/** The same words for both; a new row has its own id and time. */
export const told = (answer: Answer) =>
  JSON.stringify(answer).replace(NEW_WITH_EVERY_CALL, "NEW");
