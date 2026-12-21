/** The name being typed after the last `@`, or null when no mention is in progress. */
const mentionQuery = (text: string): string | null => /(?:^|\s)@([^@\n]*)$/.exec(text)?.[1] ?? null;

export const suggestMentions = (text: string, names: readonly string[]): string[] => {
  const query = mentionQuery(text)?.toLowerCase();
  if (query === undefined) return [];
  return names.filter((name) => name.toLowerCase().startsWith(query)).slice(0, 5);
};

export const completeMention = (text: string, name: string): string =>
  `${text.slice(0, text.lastIndexOf('@'))}@${name} `;
