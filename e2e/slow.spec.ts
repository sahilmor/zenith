// A bad phone connection, and none at all. Chrome only: the others can't be slowed down.
import { expect, test } from '@playwright/test';
import { addCard, newBoard, signIn } from './people';

const slow3g = {
  offline: false,
  latency: 400,
  downloadThroughput: 62_500,
  uploadThroughput: 62_500,
};

test('the home page is readable within five seconds on slow 3G', async ({ page }) => {
  const network = await page.context().newCDPSession(page);
  await network.send('Network.emulateNetworkConditions', slow3g);
  const started = Date.now();
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const seconds = (Date.now() - started) / 1000;
  console.log(`Headline after ${seconds.toFixed(1)}s on slow 3G`);
  expect(seconds).toBeLessThan(5);
});

test('impatient typing on slow 3G makes one card, not three', async ({ page }) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  const field = page.getByRole('textbox', { name: 'Add a card to Todo' });
  await expect(field).toBeVisible();
  const network = await page.context().newCDPSession(page);
  await network.send('Network.emulateNetworkConditions', slow3g);
  await field.fill('Only once');
  for (let press = 0; press < 3; press++) await field.press('Enter');
  const card = page.getByRole('button', { name: 'Only once', exact: true });
  await expect(card).toBeVisible();
  await page.reload();
  await expect(card).toHaveCount(1);
});

test('with no connection it says so, keeps what was typed, and catches up after', async ({
  page,
  context,
}) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  await addCard(page, 'Todo', 'Before the tunnel');
  await context.setOffline(true);
  const field = page.getByRole('textbox', { name: 'Add a card to Todo' });
  await field.fill('In the tunnel');
  await field.press('Enter');
  await expect(page.getByText(/could not reach the server/i).first()).toBeVisible();
  await expect(field).toHaveValue('In the tunnel');
  await context.setOffline(false);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: 'In the tunnel', exact: true })).toHaveCount(1);
});
