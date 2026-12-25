import { beforeAll, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied, expectError, expectHandled } from "./harness/expect";
import {
  createClassroom,
  createOrganization,
  createSubmission,
  createUser,
  enroll,
  uid,
} from "./harness/factories";
import { as, Browser } from "./harness/session";

const PASSWORD = "correct-horse-battery";

let room: Classroom;
let instructor: Api;

beforeAll(async () => {
  room = await createClassroom();
  instructor = await as(room.instructor);
});

const newPerson = (role: "STUDENT" | "MENTOR" | "INSTRUCTOR" = "STUDENT") => {
  const id = uid();
  return {
    name: `New ${id}`,
    username: `NEW_${id}`,
    email: `new-${id.toLowerCase()}@example.test`,
    role,
  };
};

const findUser = (username: string) =>
  db.user.findUnique({ where: { username }, include: { accounts: true } });

describe("creating users", () => {
  it.each(["STUDENT", "MENTOR", "INSTRUCTOR"] as const)(
    "stores a %s who can sign in",
    async (role) => {
      const person = newPerson(role);
      await instructor.users.createUser({ ...person, password: PASSWORD });

      expect(await findUser(person.username)).toMatchObject({
        ...person,
        organizationId: room.organization.id,
        disabledAt: null,
      });
      const signedIn = new Browser();
      expect((await signedIn.signIn(person.username, PASSWORD)).ok).toBe(true);
    },
  );

  it("does not return credentials", async () => {
    const created = await instructor.users.createUser({
      ...newPerson(),
      password: PASSWORD,
    });
    expect(created).not.toHaveProperty("oneTimePassword");
    expect(JSON.stringify(created)).not.toContain(PASSWORD);
  });

  it("rejects a taken username", async () => {
    const person = { ...newPerson(), username: room.student.username };
    await expectError(
      instructor.users.createUser({ ...person, password: PASSWORD }),
      "CONFLICT",
    );
    expect(await db.user.count({ where: { email: person.email } })).toBe(0);
  });

  it("updates a user in place", async () => {
    const student = await createUser(room.organization);
    await instructor.users.updateUser({
      id: student.id,
      name: "Renamed",
      username: student.username,
      email: student.email!,
      role: "MENTOR",
    });
    expect(await findUser(student.username)).toMatchObject({
      id: student.id,
      name: "Renamed",
      role: "MENTOR",
    });
  });

  it("deletes a user and their credentials", async () => {
    const student = await createUser(room.organization, { password: PASSWORD });
    await instructor.users.deleteUser({ id: student.id });
    expect(await findUser(student.username)).toBeNull();
    expect(await db.account.count({ where: { userId: student.id } })).toBe(0);
  });
});

describe("creating users, open issues", () => {
  // Sign-in upper-cases the username, so a lower-case one never matches.
  it.fails("accepts a lower-case username at sign-in", async () => {
    const person = newPerson();
    const username = person.username.toLowerCase();
    await instructor.users.createUser({
      ...person,
      username,
      password: PASSWORD,
    });
    expect((await new Browser().signIn(username, PASSWORD)).ok).toBe(true);
  });

  it("explains that a username or email address is taken", async () => {
    const taken = [
      { username: room.student.username },
      { email: room.student.email! },
    ];
    for (const clash of taken) {
      const person = { ...newPerson(), ...clash };
      const refusal = {
        code: "CONFLICT",
        message: expect.stringContaining(Object.values(clash)[0]!) as string,
      };
      await expect(
        instructor.users.createUser({ ...person, password: PASSWORD }),
      ).rejects.toMatchObject(refusal);
      const other = await createUser(room.organization);
      await expect(
        instructor.users.updateUser({ ...person, id: other.id }),
      ).rejects.toMatchObject(refusal);
      expect(await findUser(other.username)).toMatchObject({
        name: other.name,
        email: other.email,
      });
    }
  });

  it("keeps an account that has records, and says what they are", async () => {
    const busy = await createClassroom();
    const staff = await as(busy.instructor);
    await createSubmission(busy.enrollment, busy.assignment);
    await expect(
      staff.users.deleteUser({ id: busy.student.id }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringMatching(
        /1 course enrolment and 1 submission.*Disable the account/,
      ) as string,
    });
    await expect(
      staff.users.deleteUser({ id: busy.mentor.id }),
    ).rejects.toMatchObject({
      message: expect.stringContaining("1 assigned student") as string,
    });
    expect(
      await db.enrolledUsers.findUnique({
        where: { id: busy.enrollment.id },
        include: { submission: true },
      }),
    ).toMatchObject({
      username: busy.student.username,
      mentorUsername: busy.mentor.username,
      submission: [{}],
    });

    const noted = await createUser(busy.organization);
    await db.notes.create({
      data: { userId: noted.id, objectId: busy.cls.id, category: "CLASS" },
    });
    await expectError(staff.users.deleteUser({ id: noted.id }), "CONFLICT");
  });
});

describe("bulk import", () => {
  it("creates new people and updates existing ones by email", async () => {
    const existing = await createUser(room.organization, {
      password: "old-password-value",
    });
    const added = newPerson();
    const withoutPassword = newPerson("MENTOR");

    const result = await instructor.users.bulkUpsert([
      { ...added, password: PASSWORD },
      withoutPassword,
      {
        name: "Imported again",
        username: existing.username,
        email: existing.email!,
        role: "STUDENT",
        password: PASSWORD,
      },
    ]);
    expect(result).toHaveLength(3);

    expect(await findUser(added.username)).toMatchObject({
      ...added,
      organizationId: room.organization.id,
    });
    expect(await findUser(withoutPassword.username)).toMatchObject({
      ...withoutPassword,
      accounts: [],
    });
    expect(await findUser(existing.username)).toMatchObject({
      id: existing.id,
      name: "Imported again",
    });
    for (const { username } of [added, existing]) {
      expect((await new Browser().signIn(username, PASSWORD)).ok).toBe(true);
    }
  });

  it("sets a first password for an existing user", async () => {
    const existing = await createUser(room.organization);
    await instructor.users.bulkUpsert([
      {
        name: existing.name,
        username: existing.username,
        email: existing.email!,
        role: "STUDENT",
        password: PASSWORD,
      },
    ]);
    expect((await new Browser().signIn(existing.username, PASSWORD)).ok).toBe(
      true,
    );
  });

  it("imports nothing when a row clashes, and names every problem", async () => {
    const [fresh, twice] = [newPerson(), newPerson()];
    const elsewhere = await createUser(await createOrganization());
    const rows = [
      fresh,
      twice,
      { ...newPerson(), email: twice.email },
      { ...newPerson(), username: room.student.username },
      { ...newPerson(), email: elsewhere.email! },
    ];

    const error = await instructor.users.bulkUpsert(rows).then(
      () => null,
      (reason: Error & { code?: string }) => reason,
    );
    expect(error?.code).toBe("CONFLICT");
    for (const named of [
      twice.email,
      room.student.username,
      elsewhere.email!,
    ]) {
      expect(error?.message).toContain(named);
    }
    expect(await findUser(fresh.username)).toBeNull();
  });

  it("does not touch a person of another organisation with the same email", async () => {
    const elsewhere = await createUser(await createOrganization());
    await expect(
      instructor.users.bulkUpsert([
        {
          name: "Taken over",
          username: `NEW_${uid()}`,
          email: elsewhere.email!,
          role: "STUDENT",
        },
      ]),
    ).rejects.toThrow();
    expect(await findUser(elsewhere.username)).toMatchObject({
      name: elsewhere.name,
      organizationId: elsewhere.organizationId,
    });
  });
});

describe("courses", () => {
  it("creates a course owned by, and visible to, its instructor", async () => {
    const title = `Course ${uid()}`;
    const { id } = await instructor.courses.createCourse({
      title,
      isPublished: false,
    });

    expect(
      await db.course.findUnique({
        where: { id },
        include: { enrolledUsers: true },
      }),
    ).toMatchObject({
      title,
      isPublished: false,
      createdById: room.instructor.id,
      enrolledUsers: [{ username: room.instructor.username }],
    });
    const mine = await instructor.courses.getEnrolledCourses();
    expect(mine.map((course) => course.id)).toContain(id);
  });

  it("rejects a blank title", async () => {
    await expectError(
      instructor.courses.createCourse({ title: "  ", isPublished: true }),
      "BAD_REQUEST",
    );
  });

  it("updates and deletes a course", async () => {
    const { id } = await instructor.courses.createCourse({
      title: "Draft",
      isPublished: false,
    });
    await instructor.courses.updateCourse({
      id,
      title: "Final",
      isPublished: true,
    });
    expect(await db.course.findUnique({ where: { id } })).toMatchObject({
      title: "Final",
      isPublished: true,
    });

    await instructor.courses.deleteCourse({ id });
    expect(await db.course.findUnique({ where: { id } })).toBeNull();
  });

  it("hides unpublished courses from students", async () => {
    const course = await instructor.courses.createCourse({
      title: "Hidden",
      isPublished: false,
    });
    await enroll(room.student, course, room.mentor);
    const listed = async () =>
      (await (await as(room.student)).courses.getEnrolledCourses()).map(
        ({ id }) => id,
      );

    expect(await listed()).not.toContain(course.id);
    await instructor.courses.updateCourse({
      id: course.id,
      title: "Hidden",
      isPublished: true,
    });
    expect(await listed()).toContain(course.id);
  });
});

describe("enrolment", () => {
  it("adds a student to the course and its chat group, once", async () => {
    const student = await createUser(room.organization);
    const group = await db.chatGroup.create({
      data: {
        name: "Course chat",
        type: "COURSE",
        courseId: room.course.id,
        createdById: room.instructor.id,
      },
    });
    const target = { courseId: room.course.id, username: student.username };

    await instructor.courses.enrollStudentToCourse(target);
    expect(await db.enrolledUsers.count({ where: target })).toBe(1);
    expect(
      await db.groupMember.count({
        where: { groupId: group.id, userId: student.id },
      }),
    ).toBe(1);

    await expectError(
      instructor.courses.enrollStudentToCourse(target),
      "CONFLICT",
    );
    expect(await db.enrolledUsers.count({ where: target })).toBe(1);

    await instructor.courses.unenrollStudentFromCourse(target);
    expect(await db.enrolledUsers.count({ where: target })).toBe(0);
  });

  it.fails("handles unenrolling a student who has submitted work", async () => {
    const busy = await createClassroom();
    await createSubmission(busy.enrollment, busy.assignment);
    const staff = await as(busy.instructor);
    await expectHandled(
      staff.courses.unenrollStudentFromCourse({
        courseId: busy.course.id,
        username: busy.student.username,
      }),
    );
  });

  it("does not enrol someone from another organisation", async () => {
    const elsewhere = await createUser(await createOrganization());
    const target = { courseId: room.course.id, username: elsewhere.username };
    await expectDenied(instructor.courses.enrollStudentToCourse(target));
    expect(await db.enrolledUsers.count({ where: target })).toBe(0);
  });

  it("assigns and reassigns a mentor", async () => {
    const { course, mentor, otherMentor } = room;
    const student = await createUser(room.organization);
    await instructor.courses.enrollStudentToCourse({
      courseId: course.id,
      username: student.username,
    });

    for (const { username: mentorUsername } of [mentor, otherMentor]) {
      await instructor.courses.updateMentor({
        courseId: course.id,
        username: student.username,
        mentorUsername,
      });
      expect(
        await db.enrolledUsers.findMany({
          where: { courseId: course.id, username: student.username },
        }),
      ).toMatchObject([{ mentorUsername }]);
    }

    const mentees = async (user: typeof mentor) =>
      (
        await (
          await as(user)
        ).courses.getMentorStudents({ courseId: course.id })
      ).map(({ id }) => id);
    expect(await mentees(otherMentor)).toContain(student.id);
    expect(await mentees(mentor)).not.toContain(student.id);
  });
});
