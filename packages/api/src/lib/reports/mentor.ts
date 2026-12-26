import { TRPCError } from "@trpc/server";

import type { Db } from "@tutly/db";

import type { MentorGroup } from "../../schemas/reports";
import type { Group } from "../home/mentor-needs";
import { mentorNeeds } from "../home/mentor-needs";
import { unmarkedByMentor } from "../home/people";

/** The group of a mentor as the own home shows it, for whoever writes. */
export async function mentorGroup(
  db: Db,
  group: Group,
  now = new Date(),
): Promise<MentorGroup> {
  const { courseId, mentorUsername } = group;
  const mentor = await db.user.findFirst({
    where: {
      username: mentorUsername,
      // Nobody else's number, also not of a mentor of another course.
      assignedMentees: { some: { courseId } },
    },
    select: { mobile: true },
  });
  if (!mentor) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Mentor not found" });
  }
  const [{ items }, piles] = await Promise.all([
    mentorNeeds(db, group, now),
    unmarkedByMentor(db, [courseId], now),
  ]);
  const pile = piles.find((item) => item.mentorUsername === mentorUsername);
  return {
    needs: items,
    toMark: pile?.toMark ?? 0,
    since: pile?.since ?? null,
    older: pile?.older ?? 0,
    mobile: mentor.mobile,
  };
}
