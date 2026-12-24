// Everything that starts with an email, through the link inside it.
import { expect, test, type BrowserContextOptions } from '@playwright/test';
import { emailedLink, newBoard, newLogin, rejectCookies, signIn, signUp } from './people';

test('someone new confirms their address, invites a colleague, and the colleague joins', async ({
  page,
  browser,
}, info) => {
  const ada = await signIn(page);
  await newBoard(page, ada);
  await page.goto('/dashboard/workspace/members');
  const notice = page.getByRole('region', { name: 'Confirm your email' });
  const invite = page.getByRole('button', { name: 'Invite people' });
  await expect(invite).toBeDisabled();
  await notice.getByRole('button', { name: 'Send again' }).click();
  await expect(notice.getByText('Sent to')).toBeVisible();
  await page.goto(await emailedLink(ada.login.email, '/verify-email'));
  await expect(page.getByText('is confirmed')).toBeVisible();

  await page.goto('/dashboard/workspace/members');
  await expect(invite).toBeEnabled();
  await expect(notice).toBeHidden();
  const colleague = newLogin();
  await invite.click();
  await page.getByLabel('Email addresses').fill(colleague.email);
  await page.getByRole('button', { name: 'Send invite' }).click();
  await expect(page.getByRole('cell', { name: colleague.email })).toBeVisible();

  const other = await browser.newContext(info.project.use as BrowserContextOptions);
  const grace = await other.newPage();
  await rejectCookies(grace);
  await grace.goto(await emailedLink(colleague.email, '/invitations/accept'));
  await grace.getByRole('link', { name: 'Create an account' }).click();
  await grace.getByLabel('Your name').fill('Grace Hopper');
  await grace.getByLabel('Work email').fill(colleague.email);
  await grace.getByLabel('Password', { exact: true }).fill(colleague.password);
  await grace.getByRole('button', { name: 'Create account' }).click();
  await grace.getByRole('button', { name: 'Accept and join' }).click();
  await expect(grace.getByText('You joined Test Studio as member.')).toBeVisible();
  await grace.getByRole('link', { name: 'Open the board' }).click();
  await expect(grace.getByRole('textbox', { name: 'Add a card to Todo' })).toBeVisible();
  await grace.goto('/dashboard/workspace/members');
  await expect(grace.getByRole('cell', { name: ada.login.email })).toBeVisible();
  // The invite came by email, so there is nothing left to confirm.
  await expect(grace.getByRole('region', { name: 'Confirm your email' })).toBeHidden();
  await other.close();
});

test('a forgotten password is replaced through the emailed link, which works once', async ({
  page,
}) => {
  const { login } = await signUp(page);
  const next = newLogin();
  await rejectCookies(page);
  await page.goto('/forgot-password');
  // An address without an account gets the same answer.
  for (const email of [next.email, login.email]) {
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByText(`If an account exists for ${email}`)).toBeVisible();
    if (email === next.email)
      await page.getByRole('button', { name: 'Use a different email' }).click();
  }
  const link = await emailedLink(login.email, '/reset-password');
  await page.goto(link);
  await page.getByLabel('New password').fill(next.password);
  await page.getByLabel('Type it again').fill(next.password);
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Email').fill(login.email);
  await page.getByLabel('Password', { exact: true }).fill(next.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // The last stop for a new account. Leaving before it would be cut short by the way there.
  await expect(page).toHaveURL(/\/onboarding/);

  await page.goto(link);
  await page.getByLabel('New password').fill(login.password);
  await page.getByLabel('Type it again').fill(login.password);
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(page.getByText('This link has expired or was already used.')).toBeVisible();
});
