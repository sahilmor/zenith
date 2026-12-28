// The emails about cards: on after signing up, sent by the server, stopped from the email.
import { ObjectId } from 'mongodb';
import { expect, test, type BrowserContextOptions } from '@playwright/test';
import {
  emailedLink,
  joinWorkspace,
  newBoard,
  newLogin,
  rejectCookies,
  signIn,
  withDatabase,
  type Person,
} from './people';

/** A time zone where it is 9 in the morning right now. */
const morningZone = (): string => {
  const ahead = ((9 - new Date().getUTCHours() + 11 + 24) % 24) - 11;
  return ahead === 0 ? 'Etc/GMT' : `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;
};

test('someone new gets emails about cards, stops them from the email, and picks some again', async ({
  page,
  browser,
}, info) => {
  const ada = await signIn(page);
  const board = await newBoard(page, ada);
  const projectId = board.path.split('/').pop() ?? '';
  const other = await browser.newContext({
    ...(info.project.use as BrowserContextOptions),
    timezoneId: morningZone(),
  });
  const phone = await other.newPage();
  const login = newLogin();
  await rejectCookies(phone);
  await phone.goto('/signup');
  await phone.getByLabel('Your name').fill('Grace Hopper');
  await phone.getByLabel('Work email').fill(login.email);
  await phone.getByLabel('Password', { exact: true }).fill(login.password);
  await phone.getByRole('button', { name: 'Create account' }).click();
  await expect(phone).toHaveURL(/\/onboarding/);
  const session = await phone.evaluate(
    () => (JSON.parse(localStorage.getItem('pm-auth') ?? '') as { state: Person['session'] }).state,
  );
  const grace: Person = { login, session };
  await joinWorkspace(board.workspaceId, grace);
  const graceId = new ObjectId(grace.session.user.id);
  await withDatabase((db) =>
    db.collection('users').updateOne({ _id: graceId }, { $set: { isVerified: true } }),
  );

  // Found from the bell.
  await phone.goto(board.path);
  await phone.getByRole('button', { name: 'Notifications' }).click();
  await phone.getByRole('link', { name: 'Choose what to get by email' }).click();
  const given = phone.getByRole('checkbox', { name: 'Cards I am given' });
  const daily = phone.getByRole('checkbox', { name: 'My due cards, each morning' });
  await expect(given).toBeChecked();
  await expect(daily).toBeChecked();

  // Ada gives her a card that is due today, some minutes ago as far as the server knows.
  const headers = { Authorization: `Bearer ${ada.session.accessToken}` };
  const api = 'http://localhost:4100/api';
  const boardOf = await page.request.get(`${api}/projects/${projectId}/board`, { headers });
  const { data } = (await boardOf.json()) as { data: { columns: { id: string }[] } };
  const added = await page.request.post(`${api}/columns/${data.columns[0]?.id}/tasks`, {
    headers,
    data: {
      title: 'Fix the menu',
      assigneeIds: [grace.session.user.id],
      dueDate: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
    },
  });
  expect(added.ok(), await added.text()).toBe(true);
  await withDatabase((db) =>
    db
      .collection('users')
      .updateOne({ _id: graceId }, { $set: { dailyEmailOn: null } })
      .then(() =>
        db
          .collection('notifications')
          .updateMany({ userId: graceId }, { $set: { createdAt: new Date(Date.now() - 360_000) } }),
      ),
  );

  await phone.goto(await emailedLink(grace.login.email, 'taskId='));
  await expect(phone.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue(
    'Fix the menu',
  );
  await phone.goto(await emailedLink(grace.login.email, '/dashboard/my-work'));
  await expect(phone.getByRole('heading', { name: 'My work' })).toBeVisible();
  await expect(phone.getByRole('link', { name: 'Fix the menu' })).toBeVisible();

  // Opened where nobody is signed in, as on another computer.
  const link = await emailedLink(grace.login.email, '/stop-emails');
  const elsewhere = await browser.newContext(info.project.use as BrowserContextOptions);
  const guest = await elsewhere.newPage();
  await guest.goto(link);
  await guest.getByRole('button', { name: 'Turn them off' }).click();
  await expect(guest.getByText('We no longer email you about cards.')).toBeVisible();
  const after = await withDatabase((db) => db.collection('users').findOne({ _id: graceId }));
  expect(after?.emails).toEqual([]);
  await elsewhere.close();

  // And where she is signed in, her account shows it at once.
  await phone.goto(link);
  await phone.getByRole('button', { name: 'Turn them off' }).click();
  await expect(phone.getByText('We no longer email you about cards.')).toBeVisible();
  await phone.getByRole('link', { name: 'Choose in your account' }).click();
  await expect(given).not.toBeChecked();

  // Some of them back on.
  await given.check();
  // One save waits for the other, so the page has to stay until the second one is through.
  const saved = phone.waitForResponse((response) =>
    Boolean(response.request().postData()?.includes('"daily"')),
  );
  await daily.check();
  expect((await saved).ok()).toBe(true);
  await phone.reload();
  await expect(given).toBeChecked();
  await expect(daily).toBeChecked();
  await expect(
    phone.getByRole('checkbox', { name: 'Mentions and replies', exact: true }),
  ).not.toBeChecked();
  await other.close();
});
