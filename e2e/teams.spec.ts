import { expect, test, type BrowserContextOptions, type Page } from '@playwright/test';
import { addCard, joinWorkspace, newBoard, signIn } from './people';

const fits = async (page: Page) => {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra, `${page.url()} is ${extra}px too wide`).toBeLessThanOrEqual(0);
};

test('a project given to a team closes for everyone else at once, and opens for who joins it', async ({
  page,
  browser,
}, info) => {
  const board = await newBoard(page, await signIn(page));
  const other = await browser.newContext(info.project.use as BrowserContextOptions);
  const grace = await other.newPage();
  await joinWorkspace(board.workspaceId, await signIn(grace, 'Grace Hopper'));
  await page.goto(board.path);
  await addCard(page, 'Todo', 'Secret plan');
  await grace.goto(board.path);
  await grace.getByRole('button', { name: 'Secret plan', exact: true }).click();
  await expect(grace.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    'Secret plan',
  );

  // Ada makes a team without Grace.
  await page.goto('/dashboard/teams');
  await page.getByRole('main').getByRole('button', { name: 'New team' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Frontend');
  await page.getByRole('checkbox', { name: /Ada Byron/ }).check();
  await page.getByRole('button', { name: 'Create team' }).click();
  await expect(page.getByRole('heading', { name: 'Frontend', exact: true })).toBeVisible();
  await expect(page.getByText('No project is for this team yet')).toBeVisible();
  const teamPath = new URL(page.url()).pathname;
  await fits(page);

  // And gives the project to it. Grace, who has a card of it open, loses it without reloading.
  await page.goto(`${board.path}/settings`);
  await page.getByRole('button', { name: 'Only some teams' }).click();
  const save = page.getByRole('button', { name: 'Save who can see it' });
  await expect(save).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Frontend' }).check();
  await save.click();
  await expect(save).toBeDisabled();
  await fits(page);
  await expect(grace.getByText("You can't open this project")).toBeVisible();
  await expect(grace.getByText('Secret plan')).toHaveCount(0);
  await expect(grace.getByRole('heading', { name: 'Website' })).toHaveCount(0);
  await expect(grace.getByRole('textbox', { name: 'Title', exact: true })).toHaveCount(0);
  await grace.keyboard.press('ControlOrMeta+k');
  await expect(grace.getByRole('option', { name: /Members/ })).toBeVisible();
  await expect(grace.getByRole('option', { name: /Secret plan|Website/ })).toHaveCount(0);
  await grace.goto('/dashboard/projects');
  await expect(grace.getByText('No projects yet')).toBeVisible();
  await grace.goto(teamPath);
  await expect(grace.getByText("You're not in this team")).toBeVisible();
  await expect(grace.getByText(/Secret plan|Website/)).toHaveCount(0);

  // Everywhere on the board, the only people to pick are those who can see it.
  await page.goto(board.path);
  const names = page.getByRole('combobox', { name: 'Person' }).getByRole('option');
  await expect(names).toHaveText(['Anyone', 'Ada Byron']);
  const assignees = page.getByRole('group', { name: 'Assignees' }).getByRole('button');
  await page.getByRole('button', { name: 'New task' }).click();
  await expect(assignees).toHaveText([/Ada$/]);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Secret plan', exact: true }).click();
  await expect(assignees).toHaveText([/Ada$/]);
  await page.getByPlaceholder(/Write a comment/).fill('Ask @');
  const mentions = page.getByRole('group', { name: 'Mention suggestions' }).getByRole('button');
  await expect(mentions).toHaveText([/Ada Byron/]);

  // Grace joins the team, and the project shows up in front of her.
  await grace.goto('/dashboard/projects');
  await page.goto('/dashboard/teams');
  await page.getByRole('button', { name: 'Edit Frontend' }).click();
  await expect(page.getByRole('checkbox', { name: /Ada Byron/ })).toBeChecked();
  await page.getByRole('checkbox', { name: /Grace Hopper/ }).check();
  await page.getByRole('button', { name: 'Save team' }).click();
  await grace.getByRole('main').getByRole('link', { name: 'Website' }).click();
  await expect(grace.getByRole('button', { name: 'Secret plan', exact: true })).toBeVisible();

  // The team's page has its people, its project and what is open, and follows along.
  await grace.goto(teamPath);
  await expect(grace.getByRole('link', { name: 'Secret plan' })).toBeVisible();
  await page.goto(board.path);
  await addCard(page, 'Todo', 'Second plan');
  await expect(grace.getByRole('heading', { name: 'Open cards 2' })).toBeVisible();
  await grace.getByRole('button', { name: /Grace Hopper/ }).click();
  await expect(grace.getByText('Nothing open here')).toBeVisible();
  await grace.getByRole('button', { name: /^Nobody yet/ }).click();
  await fits(grace);
  await grace.getByRole('link', { name: 'Second plan' }).click();
  await expect(grace.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    'Second plan',
  );

  // Without the team it is for owners and admins only, and not open to everyone again.
  page.on('dialog', (dialog) => {
    expect(dialog.message()).toContain('Only owners and admins will still see Website');
    void dialog.accept();
  });
  await page.goto('/dashboard/teams');
  await page.getByRole('button', { name: 'Delete Frontend' }).click();
  await expect(grace.getByText("You can't open this project")).toBeVisible();
  await page.goto('/dashboard/projects');
  await expect(page.getByRole('link', { name: 'Website' }).last()).toBeVisible();
  await other.close();
});

test('the sidebar has the teams, folds away, and stays the way it was left', async ({ page }) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  const menu = page.getByRole('button', { name: 'Open menu' });
  const small = (page.viewportSize()?.width ?? 0) < 1024;
  // One button for it, of the kind that goes with the screen.
  await expect(page.getByRole('button', { name: /^(Open menu|Sidebar)$/ })).toHaveCount(1);
  if (small) await menu.click();

  // A team made in the sidebar opens, and shows there from then on.
  await page.getByRole('button', { name: 'New team' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Marketing');
  await page.getByRole('button', { name: 'Create team' }).click();
  await expect(page.getByRole('heading', { name: 'Marketing', exact: true })).toBeVisible();
  if (small) {
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await menu.click();
  }
  const teams = page.getByRole('navigation', { name: 'Teams' });
  const link = teams.getByRole('link', { name: 'Marketing' });
  await expect(link).toHaveAttribute('aria-current', 'page');

  // One part of it folds, and is still folded after a reload.
  await teams.getByRole('button', { name: 'Teams', exact: true }).click();
  await expect(link).toHaveCount(0);
  await page.reload();
  if (small) await menu.click();
  await expect(page.getByRole('link', { name: 'Website' })).toBeVisible();
  await expect(link).toHaveCount(0);
  await teams.getByRole('button', { name: 'Teams', exact: true }).click();
  await expect(link).toBeVisible();
  if (small) {
    await link.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    return;
  }

  // And so does all of it. The page gets the room, and a reload never shows it again by itself.
  const left = async () => (await page.getByRole('main').boundingBox())?.x;
  expect(await left()).toBe(256);
  const toggle = page.getByRole('button', { name: 'Sidebar', exact: true });
  await toggle.click();
  await expect.poll(left).toBe(0);
  await expect(teams).toHaveCount(0);
  await page.reload({ waitUntil: 'commit' });
  await page.getByRole('main').waitFor();
  expect(await left()).toBe(0);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('ControlOrMeta+b');
  await expect.poll(left).toBe(256);
  await expect(link).toBeVisible();
});
