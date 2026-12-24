import { randomBytes } from 'node:crypto';
import { MongoClient, ObjectId, type Db } from 'mongodb';
import { expect, type APIRequestContext, type Page } from '@playwright/test';

const api = 'http://localhost:4100';

export const newLogin = () => ({
  email: `${randomBytes(6).toString('hex')}@example.test`,
  password: `${randomBytes(8).toString('hex')}Aa1!`,
});

export interface Person {
  readonly login: ReturnType<typeof newLogin>;
  readonly session: { user: { id: string; name: string }; accessToken: string };
}

const post = async <T>(
  request: APIRequestContext,
  path: string,
  data: object,
  person?: Person,
): Promise<T> => {
  const response = await request.post(`${api}${path}`, {
    data,
    headers: person ? { Authorization: `Bearer ${person.session.accessToken}` } : {},
  });
  expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
  return ((await response.json()) as { data: T }).data;
};

/** Answers the cookie question, which would otherwise cover the bottom of the page. */
export const rejectCookies = (page: Page) =>
  page.addInitScript(() =>
    localStorage.setItem(
      'zenith-consent',
      JSON.stringify({ state: { consent: 'rejected' }, version: 0 }),
    ),
  );

/** Makes an account through the API, and leaves this browser signed out. */
export const signUp = async (page: Page, name = 'Ada Byron'): Promise<Person> => {
  const login = newLogin();
  const session = await post<Person['session']>(page.request, '/api/auth/signup', {
    name,
    ...login,
  });
  return { login, session };
};

/** Makes an account through the API and signs this browser in, with the cookie question answered. */
export const signIn = async (page: Page, name?: string): Promise<Person> => {
  const person = await signUp(page, name);
  await rejectCookies(page);
  await page.addInitScript((state) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', 'yes');
    localStorage.setItem('pm-auth', JSON.stringify({ state, version: 0 }));
  }, person.session);
  return person;
};

export const newBoard = async (page: Page, person: Person) => {
  const workspace = await post<{ id: string }>(
    page.request,
    '/api/workspaces',
    { name: 'Test Studio' },
    person,
  );
  const project = await post<{ id: string }>(
    page.request,
    `/api/workspaces/${workspace.id}/projects`,
    { name: 'Website', key: 'WEB' },
    person,
  );
  return { workspaceId: workspace.id, path: `/dashboard/projects/${project.id}` };
};

export const withDatabase = async <T>(work: (db: Db) => Promise<T>): Promise<T> => {
  const client = await MongoClient.connect('mongodb://127.0.0.1:27199');
  try {
    return await work(client.db('zenith-e2e'));
  } finally {
    await client.close();
  }
};

/** Puts someone in a workspace directly. email.spec.ts goes through a real invite. */
export const joinWorkspace = (workspaceId: string, person: Person) =>
  withDatabase((db) =>
    db.collection('workspacemembers').insertOne({
      workspaceId: new ObjectId(workspaceId),
      userId: new ObjectId(person.session.user.id),
      role: 'member',
      status: 'active',
      joinedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );

/** The link in the newest email to this address whose link contains `part`. */
export const emailedLink = async (to: string, part: string): Promise<string> => {
  let link: string | undefined;
  await expect(async () => {
    const [email] = await withDatabase((db) =>
      db
        .collection<{ to: string; text: string }>('sentemails')
        .find({ to, text: { $regex: part } })
        .sort({ _id: -1 })
        .limit(1)
        .toArray(),
    );
    link = email?.text.match(/http:\S+/g)?.find((url) => url.includes(part));
    expect(link, `an email to ${to} with ${part}`).toBeTruthy();
  }).toPass({ timeout: 10_000 });
  return link ?? '';
};

export const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** Shows a column. Phones have one at a time, behind tabs; wider screens have them side by side. */
export const showColumn = async (page: Page, name: string): Promise<void> => {
  await page.getByRole('region', { name: 'Board', exact: true }).waitFor();
  const tab = page.getByRole('navigation', { name: 'Columns' }).getByRole('button', { name });
  if (await tab.isVisible()) await tab.click();
};

export const addCard = async (page: Page, columnName: string, title: string): Promise<void> => {
  await showColumn(page, columnName);
  const field = page.getByRole('textbox', { name: `Add a card to ${columnName}` });
  await field.fill(title);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: title, exact: true })).toBeVisible();
};

/** Moves a card the way this device does it: a menu on phones, dragging everywhere else. */
export const moveCard = async (page: Page, title: string, to: string): Promise<void> => {
  const menu = page.getByRole('combobox', { name: `Move ${title} to` });
  if (await menu.isVisible()) {
    await menu.selectOption({ label: to });
    return;
  }
  const from = await page.getByRole('button', { name: `Drag ${title}` }).boundingBox();
  const target = await column(page, to).boundingBox();
  if (!from || !target) throw new Error('Card or column is not on the screen');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + 10, { steps: 4 });
  await page.mouse.move(target.x + target.width / 2, target.y + 90, { steps: 12 });
  await page.mouse.up();
};
