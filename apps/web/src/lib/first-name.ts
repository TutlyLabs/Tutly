/** What to call someone. Initials in front of a name are not a name. */
export function firstName(name: string) {
  const words = name.trim().split(/\s+/);
  const word = words.find((w) => w.replace(/[^\p{L}]/gu, "").length > 2);
  if (!word) return name.trim();
  return word === word.toUpperCase() || word === word.toLowerCase()
    ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    : word;
}
