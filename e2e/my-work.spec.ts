import { expect, test, type BrowserContextOptions } from '@playwright/test';
import { addCard, column, joinWorkspace, moveCard, newBoard, showColumn, signIn } from './people';

test('My work lists the cards with your name on them, late first, until they are done', async ({
  page,
  browser,
}, info) => {
  const board = await newBoard(page, await signIn(page));
  const other = await browser.newContext(info.project.use as BrowserContextOptions);
  const grace = await other.newPage();
  await joinWorkspace(board.workspaceId, await signIn(grace, 'Grace Hopper'));

  // First in the menu, and empty for now.
  await page.goto(board.path);
  if ((page.viewportSize()?.width ?? 0) < 1024)
    await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'My work' }).click();
  await expect(page.getByText('Nothing on your list')).toBeVisible();

  // Grace gives Ada a card that is late, and one without a date. Both show up by themselves.
  await grace.goto(board.path);
  await addCard(grace, 'Todo', 'Not for Ada');
  for (const [title, due] of [
    ['Order paper', ''],
    ['Pay the printer', '2026-01-05'],
  ] as const) {
    await grace.getByRole('button', { name: 'New task' }).click();
    await grace.getByRole('textbox', { name: 'Title' }).fill(title);
    await grace
      .getByRole('group', { name: 'Assignees' })
      .getByRole('button', { name: /Ada/ })
      .click();
    if (due) await grace.getByLabel('Due date').fill(due);
    await grace.getByRole('button', { name: 'Create task' }).click();
    await expect(grace.getByRole('dialog')).toHaveCount(0);
  }
  await expect(page.getByRole('rowheader')).toHaveText(['Late 1', 'No date 1']);
  await expect(page.getByRole('row').filter({ hasText: 'Pay the printer' })).toContainText('Late,');
  await expect(page.getByText('Not for Ada')).toHaveCount(0);
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBeLessThanOrEqual(0);

  // A card leaves the list in any column marked as done, whatever that column is called.
  await page.getByRole('link', { name: 'Pay the printer' }).click();
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    'Pay the printer',
  );
  await page.goto(board.path);
  await expect(page.getByRole('button', { name: 'Pay the printer', exact: true })).toBeVisible();
  // A done column is still one under another name. (Right after a drag, typing would be lost.)
  await showColumn(page, 'Done');
  await page.getByRole('textbox', { name: 'Rename Done' }).fill('Shipped');
  await page.getByRole('textbox', { name: 'Rename Done' }).press('Enter');
  await showColumn(page, 'Shipped');
  await expect(page.getByRole('button', { name: 'Cards in Shipped are done' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await showColumn(page, 'Review');
  const review = column(page, 'Review').getByRole('button', { name: 'Cards in Review are done' });
  await expect(review).toHaveAttribute('aria-pressed', 'false');
  await review.click();
  await expect(review).toHaveAttribute('aria-pressed', 'true');
  await showColumn(page, 'Todo');
  await moveCard(page, 'Pay the printer', 'Review');
  await showColumn(page, 'Review');
  await expect(column(page, 'Review').getByText('Pay the printer')).toBeVisible();
  await expect(column(page, 'Review').getByText('Late,')).toHaveCount(0);

  // The project's settings say the same.
  await page.goto(`${board.path}/settings`);
  await expect(page.getByRole('checkbox', { name: 'Cards in Shipped are done' })).toBeChecked();
  const progress = page.getByRole('checkbox', { name: 'Cards in In Progress are done' });
  await progress.check();
  await page.reload();
  await expect(progress).toBeChecked();

  // Members see that a column is a done one, and leave it as it is.
  await showColumn(grace, 'Review');
  await expect(grace.getByRole('button', { name: 'Cards in Review are done' })).toBeDisabled();

  await page.goto('/dashboard/my-work');
  await expect(page.getByRole('rowheader')).toHaveText(['No date 1']);
  await other.close();
});
