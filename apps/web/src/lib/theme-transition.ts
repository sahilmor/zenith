import { flushSync } from 'react-dom';
import { useThemeStore, type ThemePreference } from '@/stores/theme-store';

const COLUMNS = 12;
/** The whole switch, in ms. */
const DURATION = 950;
/** How long one column takes to close, in ms. */
const COLUMN_TIME = 560;
/** The cobalt band at each column's leading edge, in % of the screen height. */
const BAND = 3;
const FRAMES = 48;

// Fast in the middle, hard stop at the end.
const ease = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
const clamp = (value: number) => Math.min(Math.max(value, 0), 100);

/**
 * A polygon showing, in each of the 12 columns, the slice from top[i] to bottom[i] (in %).
 * It runs left to right along the bottoms, then back along the tops, so empty slices have no area.
 */
const columnsPolygon = (slices: [top: number, bottom: number][]) => {
  const x = (column: number) => `${(column / COLUMNS) * 100}%`;
  const along = slices.flatMap(([, bottom], i) => [`${x(i)} ${bottom}%`, `${x(i + 1)} ${bottom}%`]);
  const back = slices
    .map(([top], i) => [`${x(i + 1)} ${top}%`, `${x(i)} ${top}%`])
    .reverse()
    .flat();
  return `polygon(${[...along, ...back].join(', ')})`;
};

/**
 * Keyframes for the switch. The new theme closes over the old one column by column, like shutters:
 * even columns drop from the top, odd ones rise from the bottom, starting at the clicked column.
 * The old theme keeps a gap ahead of each edge, where the cobalt behind both shows through.
 */
export function shutterFrames(originColumn: number) {
  const stagger = (DURATION - COLUMN_TIME) / (COLUMNS - 1);
  const reveal: Keyframe[] = [];
  const cover: Keyframe[] = [];
  for (let frame = 0; frame <= FRAMES; frame += 1) {
    const time = (frame / FRAMES) * DURATION;
    const shown = Array.from({ length: COLUMNS }, (_, column) => {
      const delay = Math.abs(column - originColumn) * stagger;
      return ease(Math.min(Math.max((time - delay) / COLUMN_TIME, 0), 1)) * 100;
    });
    reveal.push({
      clipPath: columnsPolygon(
        shown.map((value, column) => (column % 2 === 0 ? [0, value] : [100 - value, 100])),
      ),
    });
    cover.push({
      clipPath: columnsPolygon(
        shown.map((value, column) => {
          const band = Math.min(BAND, value, 100 - value);
          return column % 2 === 0 ? [clamp(value + band), 100] : [0, clamp(100 - value - band)];
        }),
      ),
    });
  }
  return { reveal, cover };
}

const isDark = (preference: ThemePreference) =>
  preference === 'dark' ||
  (preference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

const applyTheme = (dark: boolean) => {
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.classList.toggle('light', !dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
};

/**
 * Changes the theme with the column shutter. `originX` is where it was clicked, in px.
 * Falls back to an instant change without View Transitions or with reduced motion.
 */
export function switchTheme(next: ThemePreference, originX = window.innerWidth / 2) {
  const setPreference = useThemeStore.getState().setPreference;
  const dark = isDark(next);
  const unchanged = dark === document.documentElement.classList.contains('dark');
  if (
    unchanged ||
    !document.startViewTransition ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    setPreference(next);
    return;
  }

  const transition = document.startViewTransition(() => {
    applyTheme(dark);
    // Render now, so the new picture already shows the right switcher button pressed.
    flushSync(() => setPreference(next));
  });
  const origin = Math.min(
    COLUMNS - 1,
    Math.max(0, Math.floor((originX / window.innerWidth) * COLUMNS)),
  );
  const { reveal, cover } = shutterFrames(origin);
  void transition.ready.then(() => {
    const timing = { duration: DURATION, easing: 'linear', fill: 'both' } as const;
    const root = document.documentElement;
    root.animate(reveal, { ...timing, pseudoElement: '::view-transition-new(root)' });
    root.animate(cover, { ...timing, pseudoElement: '::view-transition-old(root)' });
  });
}
