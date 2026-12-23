const tones = [
  { fill: 'bg-accent text-accent-ink', tint: 'bg-accent/12 text-accent' },
  { fill: 'bg-teal text-accent-ink', tint: 'bg-teal/12 text-teal' },
  { fill: 'bg-green text-accent-ink', tint: 'bg-green/12 text-green' },
  { fill: 'bg-yellow text-[#0a0a0a]', tint: 'bg-yellow/25 text-yellow-text' },
  { fill: 'bg-pink text-accent-ink', tint: 'bg-pink/12 text-pink' },
] as const;

/** The same name gets the same colour, on every screen and for everyone. */
export const toneFor = (name: string) => {
  const sum = [...name.trim().toLowerCase()].reduce(
    (total, char) => (total * 31 + char.charCodeAt(0)) % 9973,
    318, // Spreads everyday labels and names evenly. Changing it changes everyone's colours.
  );
  return tones[sum % tones.length] ?? tones[0];
};
