import { beforeEach, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { TestUser } from "./harness/factories";
import { expectDenied } from "./harness/expect";
import { createOrganization, createUser } from "./harness/factories";
import { anonymous, as } from "./harness/session";

let student: TestUser;
beforeEach(async () => {
  const college = await createOrganization();
  student = await createUser(college, { name: "Ananya Rao" });
});

const card = async () => (await as(student)).planner.weekCard();
const say = (age: number | null, more = {}) => {
  const year = new Date().getFullYear() - (age ?? 0);
  const data = {
    dateOfBirth: age === null ? null : new Date(`${year}-01-01`),
    ...more,
  };
  return db.profile.upsert({
    where: { userId: student.id },
    create: { userId: student.id, ...data },
    update: data,
  });
};

it("names nobody whose age is not known, or who is under 18", async () => {
  const nobody = { person: null, page: null };
  expect(await card()).toEqual({ ...nobody, isYoung: false });
  await say(null);
  expect(await card()).toEqual({ ...nobody, isYoung: false });
  await say(15, { audience: "ANYONE", handle: `young-${student.id}` });
  expect(await card()).toEqual({ ...nobody, isYoung: true });
});

it("gives an adult the first name, and the page only when it is open", async () => {
  await say(21);
  expect(await card()).toEqual({
    person: { name: "Ananya", photo: null },
    isYoung: false,
    page: null,
  });
  const handle = `ananya-${student.id}`;
  await say(21, { audience: "ANYONE", handle });
  expect(await card()).toMatchObject({ page: `/u/${handle}` });
});

it("asks no other address for a picture", async () => {
  await say(21);
  await db.user.update({
    where: { id: student.id },
    data: { image: "http://127.0.0.1:1/secret.png" },
  });
  expect(await card()).toMatchObject({ person: { photo: null } });
});

it("is only for the owner", async () => {
  await expectDenied((await anonymous()).planner.weekCard());
});
