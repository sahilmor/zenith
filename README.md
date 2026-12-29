# Zenith

[![CI](https://github.com/sahilmor/zenith/actions/workflows/ci.yml/badge.svg)](https://github.com/sahilmor/zenith/actions/workflows/ci.yml)
[![Uptime](https://github.com/sahilmor/zenith/actions/workflows/uptime.yml/badge.svg)](https://github.com/sahilmor/zenith/actions/workflows/uptime.yml)

Zenith is a live, shared task board for small teams. Each project has one board: move a card and it
moves for everyone. Live at [www.zenithtasks.space](https://www.zenithtasks.space).

## Start here

You need Node.js 22, npm 10 and a MongoDB database.

```bash
cp .env.example .env
cp apps/server/.env.example apps/server/.env
npm install
npm run dev
```

Set `MONGODB_URI` and two different JWT secrets of 32 characters or more in both `.env` files. The
web app opens on `http://localhost:3000`, the API on `http://localhost:4000`.

No email provider on your computer? The server's log shows the link of every email it would have
sent. Set `SKIP_EMAIL_VERIFICATION=true` to have new accounts count as confirmed right away.

Emails about cards are on for everyone who signs up, and start once their address is confirmed. They
can be turned off in the account or from the email itself. The server looks every 5 minutes for what
to send (`apps/server/src/features/emails/email-rounds.ts`, which also holds the limits per day).

The same news can come as a notification, on each device where someone turns that on in their account.
It is hidden until the server has the two `VAPID` keys, which `npx web-push generate-vapid-keys` makes.

## Where things are

```text
apps/web/         Next.js site and app
  src/app/          pages
  src/features/     boards, tasks, projects, workspaces, notifications, realtime
  src/components/   shared parts, with the basics in ui/
  src/stores/       session, theme, cookie choice (kept in the browser)
apps/mobile/      the Android app, which shows the live site
apps/server/      Express API and Socket.io
  src/features/     per feature: routes, controllers, services, repositories, models
  src/middleware/   sign-in check, rate limits, errors, logging
  src/sockets/      live updates
packages/config/  environment variables, checked at start
packages/types/   types both apps share
e2e/              browser tests
scripts/          database backup and restore
docs/             architecture, and how to run it in production
```

## How it works

1. The browser asks the API for data and changes. The API is always right.
2. After a change, the API tells everyone looking at that board through Socket.io.
3. Their browsers fetch what changed.

So a live update never carries data the API would not have given that person. More in
[docs/architecture.md](docs/architecture.md).

## Commands

| Command                                                      | What it does                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------- |
| `npm run dev`                                                | Site and API, reloading as you type                             |
| `npm test`                                                   | Unit and API tests, on a database in memory                     |
| `npm run e2e`                                                | Builds the site and tests it in Chrome, Firefox, Safari, phones |
| `npm run smoke`                                              | Quick checks that only look, also for the live site             |
| `npm run lint`, `npm run typecheck`, `npm run format:check`  | What CI checks besides the tests                                |
| `npm run db:backup`, `npm run db:restore-test`, `db:restore` | See [docs/deployment.md](docs/deployment.md#database)           |

The first browser test run needs `npx playwright install`. To run part of it:
`npx playwright test -c e2e --project=iphone`.

## Adding things

**An API route.** Add it to the feature's `*.routes.ts` behind `verifyToken` and check the person's
role in the service. `endpoint-auth.test.ts` finds every route by itself and fails if a stranger, or
someone from another workspace, gets in. A route that is open on purpose goes on the list in that
file. Anything inside a project goes through `requireProjectAccess` in `utils/workspace-access.ts`:
teams decide who sees a project, roles what they can do in it. A column has a `done` setting (`isDoneColumn`): cards in it are finished, so they are
never late and not in My work or on a team's page. Its live events need a `projectId`,
so that only people who see the project get them.

**An environment variable.** Add it to `packages/config/src/env.ts` and both `.env.example` files.

**A page.** Give it a title and description. A main thing, such as projects or teams, gets its own
place in the sidebar (`components/layout/sidebar.tsx`) and in the search menu. Private pages go on the `noindex` list in
`next.config.ts`, public ones in `sitemap.ts`.

**A look.** Colors are variables in `apps/web/src/styles/globals.css`, one set for light and one for
dark. Corners are square, there is one blue, and icons come from `@/components/ui/icons`. The logo
files are in `apps/web/public/brand`.

## On phones

Zenith installs from the browser on iPhone, Android and computers, for free. `/install` shows people
how. `apps/web/public/sw.js` keeps only an offline page: a shared board must never show old cards. It
also shows notifications. iPhones allow those only from the home screen, and the Android file has none.

For Android phones without Chrome there is also `zenith.apk`, on this repository's
[releases](https://github.com/sahilmor/zenith/releases). `apps/mobile` builds it: a small
[Capacitor](https://capacitorjs.com) app around the live site, so a change to the site is in it right
away. Only a new icon, start screen or setting needs a new version.

To make one, raise `versionCode` and `versionName` in `apps/mobile/android/app/build.gradle`, then,
with Node 24, Java 21 and the Android SDK:

```bash
cd apps/mobile
npx cap sync
cd android && ./gradlew assembleRelease
cp app/build/outputs/apk/release/app-release.apk zenith.apk
gh release create android-v1.1 zenith.apk --title "Zenith for Android 1.1"
```

- The file has to be called `zenith.apk`, and it has to be in the newest release: `/install` links
  there.
- Signing needs `zenithKeystore` (a path) and `zenithKeystorePassword` in `~/.gradle/gradle.properties`.
  Keep a copy of that key. Without it nobody can update; they would have to remove the app first.
- To try your own copy of the site, run
  `npx cap run android --url http://localhost:3000 --forwardPorts 3000:3000`.
- An installed app draws under the clock and the home bar. Something fixed to an edge of the screen
  needs `env(safe-area-inset-*)`, or the class `safe-area`.

## Good to know

- The server keeps rate limits, who is online and a one-minute memory of accounts in its own memory.
  Run one copy of it. A second copy needs Redis for all three and for Socket.io.
- The free API server would sleep after 15 quiet minutes, so it calls itself every 5 minutes. If it
  sleeps anyway, waking takes about a minute. The sign-in pages wake it early and say so if it takes
  long.
- Visits and page speed are measured only after someone accepts. Addresses go through
  `clean-url.ts` first, because reset and invite links hold secrets.
- Privacy and Terms still have blanks to fill in. Until then search engines are told to skip them.
- `ponytail:` in a comment marks a shortcut taken on purpose, and says when to replace it.

## Pull requests

CI runs the checks, the tests and the browser tests on every pull request. Merging to `main` puts
the site live through Vercel and the API through Render.

Found a security problem? See [SECURITY.md](SECURITY.md).
