const PAGES = {
  course: "/courses/detail?id=",
  assignment: "/assignments/detail?id=",
  person: "/u/",
};

/** Every text in the results, however deep it stands. */
function textsIn(value: unknown, found = new Set<string>()) {
  if (typeof value === "string") found.add(value);
  else if (value && typeof value === "object") {
    for (const part of Object.values(value)) textsIn(part, found);
  }
  return found;
}

/**
 * The model marks a name as `[Name](course:id)`. It becomes a link only when
 * the results have that id, so an invented one stays a name.
 */
export function linkNames(answer: string, results: unknown) {
  const known = textsIn(results);
  return answer.replace(
    /\[([^\]]+)\]\((course|assignment|person):([^)\s]+)\)/g,
    (_, name: string, kind: keyof typeof PAGES, id: string) =>
      known.has(id)
        ? `[${name}](${PAGES[kind]}${encodeURIComponent(id)})`
        : name,
  );
}
