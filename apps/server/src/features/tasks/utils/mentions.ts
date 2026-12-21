interface Mentionable {
  readonly id: string;
  readonly name: string;
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Returns the ids of the people written as `@Full Name` in the text. */
export const findMentionedUserIds = (content: string, people: readonly Mentionable[]): string[] => {
  // Longest names first, so "@Sam Lee" is not also read as a mention of "@Sam".
  const names = [...new Set(people.map((person) => person.name.toLowerCase()))].sort(
    (first, second) => second.length - first.length,
  );
  const mentioned = new Set<string>();
  let rest = content.toLowerCase();
  for (const name of names) {
    const pattern = new RegExp(`@${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, 'gu');
    const remaining = rest.replace(pattern, ' ');
    if (remaining !== rest) mentioned.add(name);
    rest = remaining;
  }
  return people.filter((person) => mentioned.has(person.name.toLowerCase())).map(({ id }) => id);
};
