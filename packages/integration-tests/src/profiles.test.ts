import { beforeAll, describe, expect, it, vi } from "vitest";

import { db } from "@tutly/db";

import type { Classroom, TestUser } from "./harness/factories";
import type { Api } from "./harness/session";
import { outbox } from "./harness/email";
import { expectDenied, expectError } from "./harness/expect";
import {
  createClassroom,
  createCourse,
  createSubmission,
  createUser,
  enroll,
  uid,
} from "./harness/factories";
import { anonymous, as } from "./harness/session";

const HIDDEN = { isPrivate: true };
const SECRETS = {
  mobile: "9000000001",
  whatsapp: "9000000002",
  secondaryEmail: "second@example.test",
  gender: "Undisclosed",
  tshirtSize: "XXL",
};
const DETAILS = {
  ...SECRETS,
  headline: "Learning React",
  skills: ["React"],
  aboutMe: "Hello",
  hobbies: ["Chess"],
  socialLinks: { website: "https://example.test", private: "secret-link" },
  professionalProfiles: { github: "asha" },
  academicDetails: {
    college: "Northfield",
    branch: "CSE",
    academicYear: "2027",
    cgpa: "secret-cgpa",
    section: "secret-section",
    rollNumber: "secret-roll",
  },
  address: { city: "secret-city", street: "secret-street" },
  documents: { resume: "secret-resume" },
  experiences: [{ company: "Acme", role: "Intern", salary: "secret-salary" }],
  metadata: {
    projects: [{ title: "Board", url: "https://example.test", note: "secret" }],
    other: "secret-other",
  },
};

let room: Classroom;
let elsewhere: Classroom;
let visitor: Api;
let classmate: Api;

beforeAll(async () => {
  [room, elsewhere] = await Promise.all([createClassroom(), createClassroom()]);
  [visitor, classmate] = await Promise.all([anonymous(), as(room.classmate)]);
});

const newHandle = () => `p-${uid().toLowerCase()}`;

async function newStudent(profile: object = {}) {
  const user = await createUser(room.organization, {
    profile: { create: { ...DETAILS, ...profile } },
  });
  const enrollment = await enroll(user, room.course, room.mentor);
  await createSubmission(enrollment, room.assignment, { OTHER: 7 });
  return { user, api: await as(user) };
}

async function publish(api: Api) {
  const { handle } = await api.profile.setHandle({ handle: newHandle() });
  await api.profile.setAudience({ audience: "ANYONE", isAdult: true });
  return handle;
}

const pageFor = async (viewer: Api, address: string) => {
  const page = await viewer.users.getPublicProfile({ username: address });
  if ("isPrivate" in page) throw new Error("expected a page");
  return page;
};

describe("a page nobody has opened up", () => {
  it("is for the college, by username or handle", async () => {
    const { user, api } = await newStudent();
    const { handle } = await api.profile.setHandle({ handle: newHandle() });
    const outsider = await as(elsewhere.student);

    for (const address of [user.username, handle]) {
      expect((await pageFor(classmate, address)).name).toBe(user.name);
      expect(
        await visitor.users.getPublicProfile({ username: address }),
      ).toEqual(HIDDEN);
      expect(
        await outsider.users.getPublicProfile({ username: address }),
      ).toEqual(HIDDEN);
    }
  });

  it("answers visitors as an unknown address does", async () => {
    const { user } = await newStudent();
    const off = await newStudent();
    await off.api.profile.setAudience({ audience: "ONLY_ME" });
    const disabled = await newStudent();
    const handle = await publish(disabled.api);
    await db.user.update({
      where: { id: disabled.user.id },
      data: { disabledAt: new Date() },
    });

    for (const address of [
      "nobody-here",
      user.username,
      off.user.username,
      handle,
    ])
      expect(
        await visitor.users.getPublicProfile({ username: address }),
      ).toEqual(HIDDEN);
  });
});

describe("a page for anyone", () => {
  it("shows a visitor these fields and no others", async () => {
    const { user, api } = await newStudent();
    const handle = await publish(api);
    const page = await pageFor(visitor, handle);

    expect(page).toEqual({
      id: null,
      handle,
      username: null,
      isSelf: false,
      canTakeDown: false,
      isOpen: true,
      name: user.name,
      image: null,
      role: "STUDENT",
      openTo: null,
      place: null,
      takesMessages: false,
      college: room.organization.name,
      createdAt: user.createdAt,
      enrolledUsers: [
        {
          course: {
            id: room.course.id,
            title: room.course.title,
            image: null,
          },
          startDate: expect.any(Date) as Date,
        },
      ],
      profile: {
        headline: "Learning React",
        skills: ["React"],
        aboutMe: "Hello",
        hobbies: ["Chess"],
        experiences: [{ company: "Acme", role: "Intern" }],
        socialLinks: { website: "https://example.test" },
        professionalProfiles: { github: "asha" },
        academicDetails: {
          college: "Northfield",
          branch: "CSE",
          academicYear: "2027",
        },
        metadata: {
          projects: [{ title: "Board", url: "https://example.test" }],
        },
        address: {},
        dateOfBirth: null,
        gender: null,
      },
      taughtCourses: [],
      work: [],
      certificates: [],
      badges: [],
      proof: {
        skills: [],
        unread: 0,
        reviewed: null,
        year: null,
      },
      stats: null,
      instructorStats: null,
      activityHeatmap: [{ date: expect.any(String) as string, count: 1 }],
    });
  });

  it("still cannot be found by its username", async () => {
    const { user, api } = await newStudent();
    await publish(api);
    for (const viewer of [visitor, await as(elsewhere.student)])
      expect(
        await viewer.users.getPublicProfile({ username: user.username }),
      ).toEqual(HIDDEN);
  });

  it("keeps private details from classmates", async () => {
    const { user, api } = await newStudent();
    await publish(api);
    const page = await pageFor(classmate, user.username);
    const answer = JSON.stringify(page);

    expect(page).toMatchObject({ id: user.id, username: null, stats: null });
    for (const secret of [
      "secret",
      user.username,
      user.email!,
      ...Object.values(SECRETS),
    ])
      expect(answer).not.toContain(secret);
  });

  it("shows marks and roll number to the mentor and staff only", async () => {
    const { user } = await newStudent();
    for (const viewer of [room.mentor, room.instructor]) {
      const page = await pageFor(await as(viewer), user.username);
      expect(page.username).toBe(user.username);
      expect(page.stats).toMatchObject({ totalPoints: 7 });
      const { cgpa } = DETAILS.academicDetails;
      expect(page.profile?.academicDetails).toMatchObject({ cgpa });
      expect(JSON.stringify(page)).not.toContain("secret-street");
    }
    const other = await pageFor(await as(room.otherMentor), user.username);
    expect(other).toMatchObject({ username: null, stats: null });
  });

  it("holds back what the owner hides", async () => {
    const { api } = await newStudent();
    const handle = await publish(api);
    await api.profile.setHiddenSections({
      sections: ["college", "projects", "skills", "activity", "links", "about"],
    });
    expect(await pageFor(visitor, handle)).toMatchObject({
      enrolledUsers: [],
      activityHeatmap: [],
      profile: {
        headline: "Learning React",
        skills: [],
        aboutMe: null,
        hobbies: [],
        experiences: [],
        socialLinks: {},
        professionalProfiles: {},
        academicDetails: {},
        metadata: { projects: [] },
      },
    });
    expect((await pageFor(api, handle)).profile?.skills).toEqual(["React"]);
  });

  it("does not show when an instructor works", async () => {
    const { user } = await newStudent();
    const page = await pageFor(classmate, room.instructor.username);
    expect(page.activityHeatmap).toEqual([]);
    expect(page.taughtCourses).toMatchObject([{ id: room.course.id }]);
    expect(user.id).toBeTruthy();
  });
});

describe("the preview", () => {
  it("is what a visitor gets once the page is open", async () => {
    const student = await newStudent();
    await student.api.profile.setHiddenSections({ sections: ["links"] });
    const instructor = await createUser(room.organization, {
      role: "INSTRUCTOR",
      profile: { create: DETAILS },
    });
    await createCourse(instructor);

    for (const api of [student.api, await as(instructor)]) {
      const before = await api.profile.preview();
      expect(before).toMatchObject({
        id: null,
        handle: null,
        username: null,
        isSelf: false,
      });
      const handle = await publish(api);
      const seen = await pageFor(visitor, handle);
      expect({ ...before, handle, isOpen: true }).toEqual(seen);
      expect(await api.profile.preview()).toEqual(seen);

      await api.profile.setAudience({ audience: "ONLY_ME" });
      expect(await api.profile.preview()).toEqual({ ...seen, isOpen: false });
    }
  });

  it("is for people with an account", async () => {
    await expectDenied(visitor.profile.preview());
  });
});

describe("opening a page to anyone", () => {
  const open = (api: Api) =>
    api.profile.setAudience({ audience: "ANYONE", isAdult: true });

  it("needs a link and a confirmation of age", async () => {
    const { api } = await newStudent();
    await expectError(open(api), "BAD_REQUEST");
    await api.profile.setHandle({ handle: newHandle() });
    await expectError(
      api.profile.setAudience({ audience: "ANYONE" } as never),
      "BAD_REQUEST",
    );
    await open(api);
    expect(await api.profile.settings()).toMatchObject({ audience: "ANYONE" });
  });

  it("is refused under 18, and closes when the birth date says so", async () => {
    const young = { dateOfBirth: new Date(Date.now() - 15 * 365 * 86_400_000) };
    const { api } = await newStudent(young);
    await api.profile.setHandle({ handle: newHandle() });
    await expectError(open(api), "BAD_REQUEST");

    const later = await newStudent();
    const handle = await publish(later.api);
    await later.api.users.updateUserProfile({ profile: young });
    expect(await visitor.users.getPublicProfile({ username: handle })).toEqual(
      HIDDEN,
    );
    expect(await later.api.profile.settings()).toMatchObject({
      audience: "COLLEGE",
      under18: true,
    });
  });

  it("follows the older on and off switch", async () => {
    const { user, api } = await newStudent();
    await api.users.setProfilePublic({ isPublic: false });
    expect(
      await classmate.users.getPublicProfile({ username: user.username }),
    ).toEqual(HIDDEN);
    expect((await pageFor(api, user.username)).isSelf).toBe(true);
    await api.users.setProfilePublic({ isPublic: true });
    expect((await pageFor(classmate, user.username)).name).toBe(user.name);
  });
});

describe("handles", () => {
  const profileOf = (user: TestUser) =>
    db.profile.findUniqueOrThrow({ where: { userId: user.id } });

  it("forward from earlier ones, which nobody else can take", async () => {
    const { user, api } = await newStudent();
    const first = await publish(api);
    const { handle } = await api.profile.setHandle({ handle: newHandle() });

    expect((await pageFor(visitor, first)).handle).toBe(handle);
    expect((await profileOf(user)).previousHandles).toEqual([first]);
    expect(
      await classmate.profile.checkHandle({ handle: first }),
    ).toMatchObject({ problem: "TAKEN" });
    await expectError(
      classmate.profile.setHandle({ handle: first }),
      "BAD_REQUEST",
    );

    await api.profile.setHandle({ handle: first.toUpperCase() });
    expect(await profileOf(user)).toMatchObject({
      handle: first,
      previousHandles: [handle],
    });
  });

  it("cannot be a username, their own or another's", async () => {
    const { api } = await newStudent();
    const name = uid().toLowerCase();
    await createUser(room.organization, { username: name.toUpperCase() });
    await expectError(api.profile.setHandle({ handle: name }), "BAD_REQUEST");
  });

  it("go to one person when several ask at once", async () => {
    const people = await Promise.all([1, 2, 3, 4].map(() => newStudent()));
    const handle = newHandle();
    const results = await Promise.allSettled(
      people.map(({ api }) => api.profile.setHandle({ handle })),
    );
    expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(
      1,
    );
    expect(await db.profile.count({ where: { handle } })).toBe(1);
  });

  it("can change five times, and back to an earlier one after that", async () => {
    const { api } = await newStudent();
    const used: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { handle } = await api.profile.setHandle({ handle: newHandle() });
      used.push(handle);
    }
    await expectError(
      api.profile.setHandle({ handle: newHandle() }),
      "BAD_REQUEST",
    );
    await api.profile.setHandle({ handle: used[0]! });
  });

  it("are suggested from the name, without those that are taken", async () => {
    const word = uid().replace(/\d/g, "x").toLowerCase();
    const name = `Asha ${word}`;
    const [one, two] = await Promise.all(
      [1, 2].map(async () => as(await createUser(room.organization, { name }))),
    );
    const [best] = await one!.profile.suggestHandles();
    expect(best).toBe(`asha-${word}`);
    await one!.profile.setHandle({ handle: best! });
    const others = await two!.profile.suggestHandles();
    expect(others).toHaveLength(3);
    expect(others).not.toContain(best);
  });
});

describe("the lines at the top", () => {
  const INTRO = {
    headline: "I build small things.",
    branch: "CSE",
    academicYear: "2028",
    place: "Hyderabad",
    openTo: "Open to internships",
  };

  it("are saved without touching what lives beside them", async () => {
    const { user, api } = await newStudent();
    await api.profile.setIntro(INTRO);
    const { place, openTo } = INTRO;
    expect(await pageFor(classmate, user.username)).toMatchObject({
      place,
      openTo,
      profile: {
        headline: INTRO.headline,
        academicDetails: { branch: "CSE", academicYear: "2028" },
        metadata: { projects: [{ title: "Board" }] },
      },
    });
    const stored = await db.profile.findUniqueOrThrow({
      where: { userId: user.id },
    });
    const { cgpa } = DETAILS.academicDetails;
    expect(stored.academicDetails).toMatchObject({ cgpa });
    expect(stored.metadata).toMatchObject({ other: "secret-other" });
  });

  it("can be emptied, and work for a profile that does not exist yet", async () => {
    const user = await createUser(room.organization);
    const api = await as(user);
    await api.profile.setIntro(INTRO);
    await api.profile.setIntro({
      headline: "",
      branch: "",
      academicYear: "",
      place: "",
      openTo: "",
    });
    expect(await pageFor(classmate, user.username)).toMatchObject({
      place: null,
      openTo: null,
      profile: { headline: null },
    });
  });
});

describe("writing to the owner of a page", () => {
  const MESSAGE = {
    name: "Ravi <b>Kumar</b>",
    email: "ravi@company.test",
    message: "Your shop works well. <a href='https://x.test'>Look</a>",
  };
  const takeMessages = (api: Api, takesMessages = true) =>
    api.profile.setIntro({
      headline: "",
      branch: "",
      academicYear: "",
      place: "",
      openTo: "",
      takesMessages,
    });
  const mailTo = ({ email }: TestUser) =>
    outbox.filter(({ to }) => to.includes(email!));

  it("starts off, and works only while the page is open to anyone", async () => {
    const { user, api } = await newStudent();
    const address = await publish(api);
    const write = (viewer = visitor) =>
      viewer.profile.contact({ address, ...MESSAGE });
    await expectError(write(), "NOT_FOUND");

    await takeMessages(api);
    expect(await pageFor(visitor, address)).toMatchObject({
      takesMessages: true,
    });
    await api.profile.setAudience({ audience: "COLLEGE" });
    expect(await pageFor(classmate, address)).toMatchObject({
      takesMessages: false,
    });
    await expectError(write(classmate), "NOT_FOUND");
    expect(mailTo(user)).toEqual([]);
  });

  it("passes the words on as plain text and tells nobody the address", async () => {
    const { user, api } = await newStudent();
    const address = await publish(api);
    await takeMessages(api);
    expect(JSON.stringify(await pageFor(visitor, address))).not.toContain(
      user.email,
    );
    expect(
      await visitor.profile.contact({ address, ...MESSAGE }),
    ).toBeUndefined();

    const [mail] = await vi.waitFor(() => {
      const found = mailTo(user);
      expect(found).toHaveLength(1);
      return found;
    });
    expect(mail).toMatchObject({ to: [user.email], replyTo: MESSAGE.email });
    expect(mail?.subject).not.toContain("Ravi");
    expect(mail?.body).toContain("Your shop works well.");
    expect(mail?.body).not.toMatch(/<a |<b>Kumar/);
  });

  it("stops after ten messages a day", async () => {
    const { api } = await newStudent();
    const address = await publish(api);
    await takeMessages(api);
    const write = (index: number) =>
      visitor.profile.contact({
        address,
        ...MESSAGE,
        message: `Message number ${index}`,
      });
    for (let index = 0; index < 10; index++) await write(index);
    await expectError(write(10), "TOO_MANY_REQUESTS");
  });
});
