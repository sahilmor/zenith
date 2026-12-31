// What must never break, on every browser and screen size in playwright.config.ts.
import { expect, test, type BrowserContextOptions, type Page } from '@playwright/test';
import {
  addCard,
  column,
  joinWorkspace,
  moveCard,
  newBoard,
  newLogin,
  showColumn,
  signIn,
} from './people';

test('someone new signs up, names a workspace and lands on a board', async ({ page }) => {
  const login = newLogin();
  await page.goto('/signup');
  const notice = page.getByRole('region', { name: 'Cookies and measuring' });
  await notice.getByRole('button', { name: 'Reject' }).click();
  await expect(notice).toBeHidden();
  await page.getByLabel('Your name').fill('Ada Byron');
  await page.getByLabel('Work email').fill(login.email);
  await page.getByLabel('Password', { exact: true }).fill(login.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Workspace name').fill('Test Studio');
  await page.getByLabel('First project').fill('Website');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page).toHaveURL(/\/dashboard\/projects\/[a-f\d]{24}/);
  await expect(page.getByRole('textbox', { name: 'Add a card to Todo' })).toBeVisible();
  // The answer about cookies is kept.
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Add a card to Todo' })).toBeVisible();
  await expect(notice).toBeHidden();
});

test('a card is added, moved, put back with Undo, and still there after a reload', async ({
  page,
}) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  await addCard(page, 'Todo', 'Write the brief');
  await expect(page.getByText('WEB-1', { exact: true })).toBeVisible();
  await moveCard(page, 'Write the brief', 'In Progress');
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeVisible();
  await showColumn(page, 'In Progress');
  await expect(column(page, 'In Progress').getByText('Write the brief')).toBeVisible();
  await undo.click();
  await showColumn(page, 'Todo');
  await expect(column(page, 'Todo').getByText('Write the brief')).toBeVisible();
  await page.reload();
  await expect(column(page, 'Todo').getByText('Write the brief')).toBeVisible();
});

test('a moved card is never in two columns, even when saving is slow', async ({ page }) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  await addCard(page, 'Todo', 'First');
  await addCard(page, 'Todo', 'Second');
  await page.route('**/api/tasks/reorder', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });
  // Looks at every frame. The copy under the pointer while dragging is outside the columns.
  await page.evaluate(() => {
    const seen = new Set<string>();
    Object.assign(window, { seen });
    const look = () => {
      const titles = [...document.querySelectorAll('section[aria-label] article')].map(
        (card) => /First|Second/.exec(card.textContent)?.[0] ?? '',
      );
      seen.add(titles.sort().join(' '));
      requestAnimationFrame(look);
    };
    look();
  });
  // Not Done: it can be off the screen, where Firefox never tells the page about a drop.
  const saved = () => page.waitForResponse('**/api/tasks/reorder');
  const firstSaved = saved();
  await moveCard(page, 'First', 'In Progress');
  // The drop has to land before the next card can be picked up.
  await page.waitForTimeout(300);
  await moveCard(page, 'Second', 'Review');
  await firstSaved;
  await saved();
  await showColumn(page, 'In Progress');
  await expect(column(page, 'In Progress').getByText('First')).toBeVisible();
  await showColumn(page, 'Review');
  await expect(column(page, 'Review').getByText('Second')).toBeVisible();
  await expect(column(page, 'Todo').getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toEqual(
    ['First Second'],
  );
});

test('a teammate sees new cards, moves and comments without reloading', async ({
  page,
  browser,
}, info) => {
  const ada = await signIn(page);
  const board = await newBoard(page, ada);
  const other = await browser.newContext(info.project.use as BrowserContextOptions);
  const grace = await other.newPage();
  await joinWorkspace(board.workspaceId, await signIn(grace, 'Grace Hopper'));
  await Promise.all([page.goto(board.path), grace.goto(board.path)]);
  await expect(page.getByText('2 here now')).toBeAttached();

  await addCard(page, 'Todo', 'Ship it');
  await expect(grace.getByRole('button', { name: 'Ship it', exact: true })).toBeVisible();
  await moveCard(grace, 'Ship it', 'Review');
  await showColumn(page, 'Review');
  await expect(column(page, 'Review').getByText('Ship it')).toBeVisible();

  await column(page, 'Review').getByRole('button', { name: 'Ship it', exact: true }).click();
  await showColumn(grace, 'Review');
  await column(grace, 'Review').getByRole('button', { name: 'Ship it', exact: true }).click();
  await page.getByRole('textbox', { name: 'Comment' }).fill('Looks good');
  await page.getByRole('button', { name: 'Post' }).click();
  await expect(
    grace.getByRole('region', { name: 'Comments' }).getByText('Looks good'),
  ).toBeVisible();
  await other.close();
});

test('another tab of the same person shows new cards, moves and edits without reloading', async ({
  page,
  context,
}) => {
  const board = await newBoard(page, await signIn(page));
  const cards = /\/api\/boards\/[a-f\d]{24}\/tasks$/;
  // A tab loads the cards again once it hears of changes. From then on only live updates help it.
  const open = async (tab: Page) => {
    const listening = tab.waitForResponse(cards);
    await tab.goto(board.path);
    await listening;
  };
  await open(page);
  const second = await context.newPage();
  await open(second);
  let reloads = 0;
  page.on('request', (request) => {
    if (cards.test(request.url())) reloads += 1;
  });

  await addCard(page, 'Todo', 'Ship it');
  await expect(second.getByRole('button', { name: 'Ship it', exact: true })).toBeVisible();
  // The tab that made the card has it already, so it does not load the board again.
  expect(reloads).toBe(0);

  await moveCard(page, 'Ship it', 'In Progress');
  await showColumn(second, 'In Progress');
  await expect(column(second, 'In Progress').getByText('Ship it')).toBeVisible();
  await expect(column(second, 'Todo').getByRole('article')).toHaveCount(0);

  await showColumn(page, 'In Progress');
  await column(page, 'In Progress').getByRole('button', { name: 'Ship it', exact: true }).click();
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Ship it today');
  // With the keyboard, as the note about the moved card covers this button for a few seconds.
  await page.getByRole('button', { name: 'Save and close' }).press('Enter');
  await expect(second.getByRole('button', { name: 'Ship it today', exact: true })).toBeVisible();
  await expect(second.getByRole('button', { name: 'Ship it', exact: true })).toHaveCount(0);
});

test('in a column taller than the screen, Add a card stays below the last card', async ({
  page,
}) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  // Tall enough for an iPad held upright.
  for (let card = 1; card <= 12; card += 1) await addCard(page, 'Todo', `Card number ${card}`);
  const todo = column(page, 'Todo');
  const last = await todo.getByRole('article').last().boundingBox();
  const add = await todo.locator('form').boundingBox();
  if (!last || !add) throw new Error('Card or Add a card is not on the page');
  expect(add.y).toBeGreaterThanOrEqual(last.y + last.height);
});

test('a card at the bottom of a long column can be dropped straight into an empty one', async ({
  page,
}) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  for (let card = 1; card <= 12; card += 1) await addCard(page, 'Todo', `Card number ${card}`);
  const handle = page.getByRole('button', { name: 'Drag Card number 12' });
  await handle.scrollIntoViewIfNeeded();
  const menu = page.getByRole('combobox', { name: 'Move Card number 12 to' });
  test.skip(await menu.isVisible(), 'Phones show one column at a time, and have a menu for this');
  const from = await handle.boundingBox();
  if (!from) throw new Error('Card is not on the screen');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y, { steps: 4 });
  await page.mouse.move(from.x + 292, from.y - 20, { steps: 12 });
  await page.mouse.up();
  await expect(column(page, 'In Progress').getByText('Card number 12')).toBeVisible();
});

test('filters hide the other cards and give them back', async ({ page }) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  await addCard(page, 'Todo', 'Nobody has this');
  const card = page.getByRole('button', { name: 'Nobody has this', exact: true });
  const mine = page.getByRole('button', { name: 'Mine', exact: true });
  await mine.click();
  await expect(card).toBeHidden();
  await mine.click();
  await expect(card).toBeVisible();
});

test('code typed into a card or comment is shown, never run', async ({ page }) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  const attack = '<img src=x onerror="document.title=`hacked`">';
  await addCard(page, 'Todo', attack);
  await page.getByRole('button', { name: attack, exact: true }).click();
  await page.getByRole('textbox', { name: 'Comment' }).fill(attack);
  await page.getByRole('button', { name: 'Post' }).click();
  await expect(
    page.getByRole('region', { name: 'Comments' }).getByText(attack).first(),
  ).toBeVisible();
  expect(await page.locator('img[src=x]').count()).toBe(0);
  await expect(page).not.toHaveTitle(/hacked/);
});

test('signing out closes the board, and signing in opens it again', async ({ page }) => {
  const person = await signIn(page);
  const board = await newBoard(page, person);
  await page.goto(board.path);
  await expect(page.getByRole('textbox', { name: 'Add a card to Todo' })).toBeVisible();
  await page.goto('/dashboard/account');
  await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  // Without a "next" page, which would take whoever signs in after this to where Ada left.
  await page.waitForURL(/\/login$/);
  await page.goto(board.path);
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel('Email').fill(person.login.email);
  await page.getByLabel('Password', { exact: true }).fill('wrong-password-1A!');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/invalid|incorrect|wrong/i).first()).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(person.login.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('textbox', { name: 'Add a card to Todo' })).toBeVisible();
});

test('dark mode is remembered', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch theme' }).first().click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('no page is wider than the screen', async ({ page }) => {
  const board = await newBoard(page, await signIn(page));
  const inside = [
    '/dashboard',
    board.path,
    `${board.path}/settings`,
    '/dashboard/workspace/members',
    '/dashboard/workspace/settings',
    '/dashboard/account',
  ];
  for (const path of ['/', '/privacy', '/terms', ...inside]) {
    await page.goto(path);
    await expect(page.getByRole('main').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, `${path} is ${extra}px too wide`).toBeLessThanOrEqual(0);
  }
});
