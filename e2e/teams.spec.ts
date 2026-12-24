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
  await page.goto('/dashboard/workspace/members');
  await page.getByRole('button', { name: 'New team' }).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Frontend');
  await page.getByRole('checkbox', { name: /Ada Byron/ }).check();
  await page.getByRole('button', { name: 'Create team' }).click();
  await expect(page.getByRole('button', { name: 'Edit Frontend' })).toBeVisible();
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

  // Nobody can give work to someone who can't see it.
  await page.goto(board.path);
  await page.getByRole('button', { name: 'Secret plan', exact: true }).click();
  const assignees = page.getByRole('group', { name: 'Assignees' });
  await expect(assignees.getByRole('button', { name: /Ada/ })).toBeVisible();
  await expect(assignees.getByRole('button', { name: /Grace/ })).toHaveCount(0);

  // Grace joins the team, and the project shows up in front of her.
  await page.goto('/dashboard/workspace/members');
  await page.getByRole('button', { name: 'Edit Frontend' }).click();
  await expect(page.getByRole('checkbox', { name: /Ada Byron/ })).toBeChecked();
  await page.getByRole('checkbox', { name: /Grace Hopper/ }).check();
  await page.getByRole('button', { name: 'Save team' }).click();
  await grace.getByRole('main').getByRole('link', { name: 'Website' }).click();
  await expect(grace.getByRole('button', { name: 'Secret plan', exact: true })).toBeVisible();

  // Without the team it is for owners and admins only, and not open to everyone again.
  page.on('dialog', (dialog) => {
    expect(dialog.message()).toContain('Only owners and admins will still see Website');
    void dialog.accept();
  });
  await page.getByRole('button', { name: 'Delete Frontend' }).click();
  await expect(grace.getByText("You can't open this project")).toBeVisible();
  await page.goto('/dashboard/projects');
  await expect(page.getByRole('link', { name: 'Website' }).last()).toBeVisible();
  await other.close();
});
