import { apiRequest } from '@/lib/api/client';

const path = '/api/notifications/push';
// Who turned notifications on in this browser.
const ownerKey = 'zenith-push';

const isOwner = (userId: string): boolean => localStorage.getItem(ownerKey) === userId;

const subscriptionHere = async (): Promise<PushSubscription | null> =>
  // Safari on an iPhone has no pushManager until Zenith is on the home screen.
  (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription() ?? null;

const save = (subscription: PushSubscription): Promise<unknown> =>
  apiRequest(path, { method: 'PUT', body: subscription.toJSON() });

export type PushSetting =
  | { readonly state: 'on' | 'off'; readonly publicKey: string }
  | { readonly state: 'blocked' | 'needs-home-screen' };

/** How it stands on this device. Null when it can't be offered: no keys, or no push here. */
export const readPush = async (userId: string): Promise<PushSetting | null> => {
  // The Android file shows Zenith in a web view, which has no push.
  if ('Capacitor' in window) return null;
  const { publicKey } = await apiRequest<{ publicKey: string | null }>(path);
  if (!publicKey) return null;
  if (!('PushManager' in window))
    // Only iPhones and iPads have `standalone`: false in Safari, true from the home screen.
    return 'standalone' in navigator && !navigator.standalone
      ? { state: 'needs-home-screen' }
      : null;
  if (Notification.permission === 'denied') return { state: 'blocked' };
  return { state: (await subscriptionHere()) && isOwner(userId) ? 'on' : 'off', publicKey };
};

export const turnOnPush = async (publicKey: string, userId: string): Promise<void> => {
  // Asked first: browsers only show the question right after a tap.
  if ((await Notification.requestPermission()) !== 'granted')
    throw new Error('Your browser did not allow notifications.');
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  const subscription = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  localStorage.setItem(ownerKey, userId);
  try {
    await save(subscription);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
};

export const turnOffPush = async (): Promise<void> => {
  const subscription = await subscriptionHere();
  if (!subscription) return;
  // Either one is enough to stop them, so neither waits for the other.
  await Promise.all([
    subscription.unsubscribe(),
    apiRequest(path, { method: 'DELETE', body: { endpoint: subscription.endpoint } }).catch(
      () => undefined,
    ),
  ]);
};

/** The server forgets devices when a password changes. This keeps the one someone is signed in on. */
export const keepPush = async (userId: string): Promise<void> => {
  const subscription = await subscriptionHere();
  if (!subscription) return;
  if (isOwner(userId)) await save(subscription);
  // Left by someone whose session ran out. Their news is not for whoever signed in now.
  else await subscription.unsubscribe();
};
