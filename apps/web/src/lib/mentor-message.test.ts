import { describe, expect, it } from "vitest";

import type { MentorGroup } from "./mentor-message";
import { mentorMessage } from "./mentor-message";
import type { NeedReason } from "./needs";
import { whatsappLink } from "./whatsapp";

const now = new Date("2026-12-26T06:00:00Z");
const need = (name: string, ...reasons: NeedReason[]) => ({
  person: { id: name, username: name, name, image: null },
  reasons,
  last: [],
});
const missed = (inARow: number, lastThere: string | null): NeedReason => ({
  kind: "MISSED",
  inARow,
  attended: lastThere ? 20 : 0,
  held: 40,
  lastThere: lastThere ? new Date(lastThere) : null,
});
const nothing: MentorGroup = { needs: [], toMark: 0, since: null, older: 0 };

describe("the message to a mentor", () => {
  it("names a few people and counts the rest", () => {
    const needs = [
      need("Vikram Shetty", missed(3, "2026-12-18T06:00:00Z")),
      need("Rahul Das", {
        kind: "STUCK",
        work: { id: "1", title: "Assignment 4", topic: null },
        test: "Shows a list",
        times: 4,
      }),
      need("Imran Shaikh", missed(9, "2026-12-15T06:00:00Z")),
      need("Sana Thomas", missed(40, null)),
      need("Kabir Khan", missed(12, "2026-12-02T06:00:00Z")),
    ];
    const since = new Date("2026-12-23T06:00:00Z");
    expect(
      mentorMessage(
        "ARJUN MENON",
        { needs, toMark: 4, since, older: 12 },
        undefined,
        now,
      ),
    ).toBe(`Hello Arjun, your group this week:

Not here
Vikram Shetty, missed the last 3 classes
Imran Shaikh, not here since 15 December
Sana Thomas, was never there
and 1 more

Could use help
Rahul Das, same test failed 4 times

To mark
4 hand-ins, the oldest from Wednesday
12 hand-ins from more than a month ago

Could you write to them today?`);
  });

  it("asks for marks when nobody stays away", () => {
    expect(
      mentorMessage(
        "Divya Pillai",
        { ...nothing, toMark: 1, since: now },
        "Biology",
        now,
      ),
    ).toBe(`Hello Divya, your group in Biology this week:

To mark
1 hand-in, the oldest from today

Could you mark them today?`);
  });

  it("thanks when nothing is open", () => {
    expect(mentorMessage("Priya Nair", nothing, undefined, now)).toBe(
      "Hello Priya, your group is doing well: nobody stays away and nothing waits for a mark. Thank you!",
    );
  });
});

describe("the link to WhatsApp", () => {
  it.each([
    ["90000 00001", "919000000001"],
    ["09000000001", "919000000001"],
    ["+44 7700 900123", "447700900123"],
    ["12345", ""],
    [null, ""],
  ])("turns %s into %s", (mobile, number) => {
    expect(whatsappLink(mobile, "Hi & bye\nThere")).toBe(
      `https://wa.me/${number}?text=Hi%20%26%20bye%0AThere`,
    );
  });
});
