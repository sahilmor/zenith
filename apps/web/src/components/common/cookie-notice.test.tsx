import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useConsentStore } from '@/stores/consent-store';
import { CookieNotice, CookieSettings } from './cookie-notice';

interface Props {
  beforeSend: (event: { url: string }) => { url: string } | null;
}
const seen = vi.hoisted(() => {
  // The store saves here. Newer Node versions hide jsdom's own copy.
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  });
  return { beforeSend: undefined as Props['beforeSend'] | undefined };
});

vi.mock('@vercel/analytics/next', () => ({
  Analytics: ({ beforeSend }: Props) => {
    seen.beforeSend = beforeSend;
    return <i data-testid="analytics" />;
  },
}));
vi.mock('@vercel/speed-insights/next', () => ({ SpeedInsights: () => null }));

beforeEach(() => useConsentStore.setState({ consent: null }));

it('measures nothing until someone accepts, and nothing after they reject', async () => {
  render(<CookieNotice />);
  expect(screen.queryByTestId('analytics')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
  expect(screen.queryByRole('region', { name: 'Cookies and measuring' })).toBeNull();
  expect(screen.queryByTestId('analytics')).toBeNull();
});

it('measures after a yes, with clean addresses, and stops when the answer changes', async () => {
  render(
    <>
      <CookieNotice />
      <CookieSettings />
    </>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
  await waitFor(() => expect(screen.getByTestId('analytics')).toBeInTheDocument());
  expect(seen.beforeSend?.({ url: '/reset-password?token=secret' })?.url).toBe('/reset-password');

  fireEvent.click(screen.getByRole('button', { name: 'Cookie settings' }));
  fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
  expect(seen.beforeSend?.({ url: '/' })).toBeNull();
});
