// Quick checks that the important pages are up. They only look, so they are safe on the live site:
//   E2E_BASE_URL=https://www.zenithtasks.space E2E_API_URL=https://zenith-singapore.onrender.com npm run smoke
import { expect, test } from '@playwright/test';

const api = process.env.E2E_API_URL ?? 'http://localhost:4100';

test('the home page says what Zenith is and leads to sign up', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page).toHaveTitle(/Zenith/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Create account' }).first().click();
  await expect(page).toHaveURL(/\/signup/);
  await expect(page.getByLabel('Your name')).toBeVisible();
  expect(errors).toEqual([]);
});

test('boards are closed to someone who is not signed in', async ({ page, request }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login\?next=/);
  expect((await request.get(`${api}/api/workspaces`)).status()).toBe(401);
});

test('the API and its database are ready, and a wrong password is turned away', async ({
  request,
}) => {
  const ready = await request.get(`${api}/health/ready`, { timeout: 40_000 });
  expect(await ready.json()).toMatchObject({ status: 'ready' });
  const login = await request.post(`${api}/api/auth/login`, {
    data: { email: 'nobody@example.test', password: 'not-a-real-password' },
  });
  expect(login.status()).toBe(401);
  expect(await login.text()).not.toContain('stack');
});

test('search engines can read the site, and only the public part', async ({ page, request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('/sitemap.xml');
  const addresses = [
    ...(await (await request.get('/sitemap.xml')).text()).matchAll(/<loc>(.*?)</g),
  ];
  expect(addresses.length).toBeGreaterThan(0);
  for (const [, address = ''] of addresses) {
    await page.goto(new URL(address).pathname);
    await expect(page).toHaveTitle(/Zenith/);
    await expect(page.locator('link[rel=canonical]')).toHaveCount(1);
    expect(
      (await page.locator('meta[name=description]').getAttribute('content'))?.length,
    ).toBeGreaterThan(50);
    expect(await page.locator('meta[name=robots][content*=noindex]').count()).toBe(0);
  }
  const facts = await page
    .goto('/')
    .then(() => page.locator('script[type="application/ld+json"]').textContent());
  const types = (JSON.parse(facts ?? '{}') as { '@graph': { '@type': string }[] })['@graph'];
  expect(types.map((entry) => entry['@type'])).toContain('FAQPage');
  expect((await request.get('/llms.txt')).ok()).toBe(true);
  for (const path of ['/dashboard', '/reset-password', '/invitations/accept'])
    expect((await request.get(path)).headers()['x-robots-tag'], path).toBe('noindex');
});

test('link previews, icons and safety headers are in place', async ({ page, request }) => {
  const home = await request.get('/');
  expect(home.headers()).toMatchObject({
    'content-security-policy': "frame-ancestors 'none'",
    'x-content-type-options': 'nosniff',
  });
  await page.goto('/');
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  const { pathname, search } = new URL(image ?? '');
  for (const path of [
    `${pathname}${search}`,
    '/favicon.ico',
    '/apple-icon',
    '/manifest.webmanifest',
  ])
    expect((await request.get(path)).status(), path).toBe(200);
});

test('the install page has what each device needs', async ({ page, request }) => {
  await page.goto('/install');
  for (const device of ['iPhone and iPad', 'Android', 'Computer'])
    await expect(page.getByRole('heading', { name: device })).toBeVisible();
  const manifest = (await (await request.get('/manifest.webmanifest')).json()) as {
    start_url: string;
    icons: { src: string }[];
    shortcuts: { url: string }[];
  };
  for (const path of [
    manifest.start_url,
    ...manifest.icons.map((icon) => icon.src),
    ...manifest.shortcuts.map((shortcut) => shortcut.url),
  ])
    expect((await request.get(path)).ok(), path).toBe(true);
});

test('without a connection it says so, and opens by itself when it is back', async ({
  page,
  context,
}) => {
  await page.goto('/login');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.goto('/signup');
  await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByLabel('Your name')).toBeVisible();
});
