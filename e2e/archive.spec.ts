import { expect, test } from '@playwright/test';
import { addCard, column, newBoard, showColumn, signIn } from './people';

test('an archived card can be found and brought back, long after Undo is gone', async ({
  page,
}) => {
  const board = await newBoard(page, await signIn(page));
  await page.goto(board.path);
  await addCard(page, 'In Progress', 'Keep me');
  await addCard(page, 'In Progress', 'Order the banner');

  // The search menu finds the cards of a board that was opened.
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox', { name: 'Search Zenith' }).fill('banner');
  await page.getByRole('option', { name: /Order the banner/ }).click();
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    'Order the banner',
  );
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Order the banner', exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Archived cards' }).click();
  await expect(page.getByRole('heading', { name: 'Archived cards' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Order the banner' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Keep me' })).toHaveCount(0);
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Restore Order the banner' }).click();
  await expect(page.getByText('Nothing archived')).toBeVisible();
  await page.getByRole('link', { name: 'Back to board' }).click();
  await showColumn(page, 'In Progress');
  await expect(
    column(page, 'In Progress').getByRole('button', { name: 'Order the banner', exact: true }),
  ).toBeVisible();
});
