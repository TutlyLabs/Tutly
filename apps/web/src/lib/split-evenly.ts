export interface Load {
  username: string;
  students: number;
}

/** Each one goes to the mentor with the fewest students at that moment. */
export function splitEvenly(
  usernames: readonly string[],
  mentors: readonly Load[],
) {
  const groups = mentors.map(({ username, students }) => ({
    mentorUsername: username,
    students,
    usernames: [] as string[],
  }));
  if (groups.length === 0) return [];
  for (const username of usernames) {
    const smallest = groups.reduce((least, group) =>
      group.students + group.usernames.length <
      least.students + least.usernames.length
        ? group
        : least,
    );
    smallest.usernames.push(username);
  }
  return groups;
}
