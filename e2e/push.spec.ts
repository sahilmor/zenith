// Notifications from the device: the switch in the account. These browsers have no push service
// behind them, so the test plays that part. The page, the API and the database are real.
import { ObjectId } from 'mongodb';
import { expect, test } from '@playwright/test';
import { newBoard, signIn, withDatabase, type Person } from './people';

const devicesOf = (person: Person) =>
  withDatabase((db) =>
    db
      .collection('pushsubscriptions')
      .countDocuments({ userId: new ObjectId(person.session.user.id) }),
  );

test('notifications are turned on and off per device, and go off when signing out', async ({
  page,
}) => {
  const ada = await signIn(page);
  await newBoard(page, ada);
  await page.addInitScript(() => {
    const here = () => {
      const endpoint = localStorage.getItem('test-push');
      return endpoint
        ? {
            endpoint,
            toJSON: () => ({ endpoint, keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } }),
            unsubscribe: async () => localStorage.removeItem('test-push'),
          }
        : null;
    };
    const pushManager = {
      getSubscription: async () => here(),
      subscribe: async () => {
        const id = Math.random().toString(36).slice(2);
        localStorage.setItem('test-push', `https://fcm.googleapis.com/fcm/send/${id}`);
        return here();
      },
    };
    const question = {
      permission: 'default',
      requestPermission: async () => {
        sessionStorage.setItem('asked', 'yes');
        return 'granted';
      },
    };
    Object.defineProperty(window, 'PushManager', { value: {}, configurable: true });
    Object.defineProperty(window, 'Notification', { value: question, configurable: true });
    Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', {
      get: () => pushManager,
      configurable: true,
    });
  });
  await page.goto('/dashboard/account');
  const toggle = page.getByRole('checkbox', { name: 'Cards, mentions and replies' });
  await expect(toggle).not.toBeChecked();
  expect(await page.evaluate(() => sessionStorage.getItem('asked'))).toBeNull();

  await toggle.check();
  await expect(page.getByText('Notifications saved')).toBeVisible();
  expect(await devicesOf(ada)).toBe(1);
  await page.reload();
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect.poll(() => devicesOf(ada)).toBe(0);

  // Turned on by someone whose session ran out, before Ada signed in on the same browser.
  await toggle.check();
  await expect.poll(() => devicesOf(ada)).toBe(1);
  await page.evaluate(() => localStorage.setItem('zenith-push', 'someone else'));
  await page.reload();
  await expect(toggle).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('test-push'))).toBeNull();

  await withDatabase((db) =>
    db.collection('pushsubscriptions').deleteMany({ userId: new ObjectId(ada.session.user.id) }),
  );
  await toggle.check();
  await expect.poll(() => devicesOf(ada)).toBe(1);
  await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await devicesOf(ada)).toBe(0);
});

test('Safari on an iPhone is told to put Zenith on the home screen first', async ({ page }) => {
  await newBoard(page, await signIn(page));
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'PushManager');
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
  });
  await page.goto('/dashboard/account');
  await page.getByRole('link', { name: 'See how to add it' }).click();
  await expect(page).toHaveURL(/\/install/);
});
