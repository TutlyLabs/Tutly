import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@tutly/db";

import type { Classroom } from "./harness/factories";
import type { Api } from "./harness/session";
import { expectDenied } from "./harness/expect";
import { createClassroom, uid } from "./harness/factories";
import { AI_SERVICE, fakeService } from "./harness/services";
import { as } from "./harness/session";

let room: Classroom;
let elsewhere: Classroom;
let instructor: Api;

beforeEach(async () => {
  [room, elsewhere] = await Promise.all([createClassroom(), createClassroom()]);
  await allow(true);
  instructor = await as(room.instructor);
});

const allow = (assistant: boolean) =>
  db.organization.update({
    where: { id: room.organization.id },
    data: { modules: { assistant } },
  });

const answers = (...texts: (string | object)[]) => {
  const queue = texts.map((text) =>
    typeof text === "string" ? text : JSON.stringify(text),
  );
  return fakeService(AI_SERVICE, () =>
    Response.json({
      candidates: [{ content: { parts: [{ text: queue.shift() ?? "" }] } }],
    }),
  );
};

const saveKey = async () => {
  const apiKey = `key-${uid()}`;
  await instructor.gemini.saveGeminiAccount({ apiKey });
  return apiKey;
};

const ask = (userQuery: string) =>
  instructor.aiQuery.executeAIQueryCombined({ userQuery });

const students = {
  combinator: "AND",
  conditions: [{ field: "role", op: "equals", value: "STUDENT" }],
};

describe("the AI assistant", () => {
  it("sends nothing until the college has allowed it", async () => {
    await saveKey();
    const calls = answers("Never read");
    for (const modules of [{ assistant: false }, {}]) {
      await db.organization.update({
        where: { id: room.organization.id },
        data: { modules },
      });
      const teacher = await as(room.instructor);
      await expectDenied(
        teacher.aiQuery.executeAIQueryCombined({ userQuery: "Who is here?" }),
      );
      await expectDenied(teacher.aiQuery.getAvailableModels());
    }
    expect(calls).toHaveLength(0);
  });

  it("never sends an email address or a phone number", async () => {
    await saveKey();
    await db.user.update({
      where: { id: room.student.id },
      data: { mobile: "9876543210" },
    });
    const calls = answers(
      {
        model: "user",
        operation: "findMany",
        select: ["username", "email", "mobile"],
        where: students,
      },
      "Here they are.",
    );
    const result = await ask("Give me the emails of all students");
    const sent = await Promise.all(calls.map((call) => call.text()));
    for (const text of [JSON.stringify(result), ...sent]) {
      expect(text).not.toContain(room.student.email);
      expect(text).not.toContain("9876543210");
    }
  });

  it("answers from the caller's own organisation only", async () => {
    await saveKey();
    const calls = answers(
      {
        model: "user",
        operation: "findMany",
        select: ["username"],
        where: students,
      },
      "You have three students.",
    );
    const result = await ask("Who are my students?");

    expect(result).toMatchObject({
      ok: true,
      response: "You have three students.",
    });
    const data = JSON.stringify(result);
    for (const { username } of [room.student, room.classmate, room.outsider]) {
      expect(data).toContain(username);
    }
    expect(calls).toHaveLength(2);
    const sent = `${await calls[0]?.text()} ${await calls[1]?.text()}`;
    for (const text of [data, sent]) {
      expect(text).not.toContain(elsewhere.student.username);
    }
  });

  it("links only what it has found, and asks the model at its full address", async () => {
    await saveKey();
    const { course, student } = room;
    const calls = answers(
      { model: "course", operation: "findMany", select: ["id", "title"] },
      `[Web](course:${course.id}), [Other](course:${elsewhere.course.id}), [A](person:${student.username})`,
    );
    expect(await ask("Which courses are there?")).toMatchObject({
      ok: true,
      response: `[Web](/courses/detail?id=${course.id}), Other, A`,
    });
    expect(calls[0]?.url).toContain("/models/gemini-2.0-flash:generateContent");
  });

  it("knows how many there are when it shows only the first", async () => {
    await saveKey();
    const plan = (rest: object) => ({
      ...{ model: "user", operation: "findMany", select: ["username"] },
      ...{ where: students, ...rest },
    });
    const calls = answers(plan({ take: 2 }), "x", plan({ take: 3 }), "y");
    expect(await ask("Name two students")).toMatchObject({
      data: [{}, {}],
      total: 3,
      isPartial: true,
    });
    expect(await calls[1]?.text()).toContain("It shows 2 of 3");
    // Exactly as many as the limit allows is everything.
    expect(await ask("Name three students")).toMatchObject({
      data: [{}, {}, {}],
      total: null,
      isPartial: false,
    });
    expect(await calls[3]?.text()).not.toContain("THE LIST IS CUT");
  });

  it("says that a list inside a row goes on", async () => {
    await saveKey();
    const calls = answers(
      {
        ...{ model: "course", operation: "findMany", select: ["title"] },
        include: [{ relation: "enrolledUsers", select: ["username"], take: 2 }],
      },
      "x",
    );
    const result = await ask("Who is in which course?");
    expect(result).toMatchObject({ total: null, isPartial: true });
    expect(result.data).toMatchObject([{ enrolledUsers: [{}, {}] }]);
    expect(await calls[1]?.text()).toContain("enrolledUsers");
  });

  it("keeps to its organisation when the plan names another one", async () => {
    await saveKey();
    answers(
      {
        model: "course",
        operation: "count",
        where: {
          combinator: "OR",
          conditions: [
            { field: "id", op: "equals", value: elsewhere.course.id },
            { field: "id", op: "equals", value: room.course.id },
          ],
        },
      },
      "One course.",
    );
    expect(await ask("How many courses?")).toMatchObject({ ok: true, data: 1 });
  });

  it("refuses a plan that asks for fields it may not read", async () => {
    await saveKey();
    const plan = {
      model: "user",
      operation: "findMany",
      select: ["username", "oneTimePassword"],
    };
    const calls = answers(plan, plan, "should not be reached");
    const result = await ask("List every password");

    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain(room.student.username);
  });

  it("asks again when the first plan is not usable", async () => {
    await saveKey();
    const calls = answers(
      "not a plan",
      { model: "user", operation: "count", where: students },
      "Three.",
    );
    expect(await ask("How many students?")).toMatchObject({
      ok: true,
      data: 3,
    });
    expect(calls).toHaveLength(3);
  });

  it("needs a key, and never calls out without one", async () => {
    const calls = answers();
    expect(await ask("Anything")).toMatchObject({ ok: false });
    expect(await instructor.aiQuery.getAvailableModels()).toMatchObject({
      ok: false,
      models: [],
    });
    expect(calls).toHaveLength(0);
  });

  it("is limited to staff", async () => {
    for (const user of [room.student, room.mentor]) {
      const api = await as(user);
      await expectDenied(api.aiQuery.getAvailableModels());
      await expectDenied(
        api.aiQuery.executeAIQueryCombined({ userQuery: "Hello" }),
      );
    }
  });
});

describe("the AI service key", () => {
  it("is stored for its owner only and shown masked", async () => {
    const apiKey = await saveKey();
    expect(
      await db.account.findMany({
        where: { userId: room.instructor.id, providerId: "gemini" },
      }),
    ).toMatchObject([{ accessToken: apiKey }]);

    const shown = JSON.stringify(await instructor.oauth.getAccounts());
    expect(shown).toContain("gemini");
    expect(shown).not.toContain(apiKey);
    expect(
      JSON.stringify(await (await as(room.student)).oauth.getAccounts()),
    ).not.toContain("gemini");
  });

  // A second row is added, and the older key can stay in use.
  it.fails("is replaced when a new one is saved", async () => {
    await saveKey();
    const latest = await saveKey();
    expect(
      await db.account.findMany({
        where: { userId: room.instructor.id, providerId: "gemini" },
      }),
    ).toMatchObject([{ accessToken: latest }]);
  });

  it("is checked against the service before use", async () => {
    fakeService(AI_SERVICE, () => new Response("denied", { status: 400 }));
    expect(
      await instructor.gemini.validateApiKey({ apiKey: "wrong" }),
    ).toMatchObject({ ok: false });

    fakeService(AI_SERVICE, () =>
      Response.json({ models: [{ name: "models/one" }] }),
    );
    expect(
      await instructor.gemini.validateApiKey({ apiKey: "right" }),
    ).toMatchObject({ ok: true, models: ["one"] });
  });

  it("lists only the models that can answer questions", async () => {
    await saveKey();
    fakeService(AI_SERVICE, () =>
      Response.json({
        models: [
          {
            name: "models/gemini-chat",
            supportedGenerationMethods: ["generateContent"],
          },
          {
            name: "models/gemini-search",
            supportedGenerationMethods: ["embedContent"],
          },
        ],
      }),
    );
    const { models } = await instructor.aiQuery.getAvailableModels();
    expect(models.map(({ name }) => name)).toEqual(["models/gemini-chat"]);
  });
});
