# Running Zenith in production

| Part     | Where         | Address                                                          |
| -------- | ------------- | ---------------------------------------------------------------- |
| Site     | Vercel        | `https://www.zenithtasks.space` (the bare domain redirects here) |
| API      | Render        | `https://zenith-singapore.onrender.com`                          |
| Database | MongoDB Atlas | in `MONGODB_URI` on Render                                       |
| Email    | Resend        | sends as `EMAIL_FROM`                                            |
| Errors   | Sentry        | off until `SENTRY_DSN` is set                                    |

The API runs in Singapore because the database is in Mumbai: opening a board asks the database several
times, and from Oregon each time took a quarter of a second. Render can't move a service to another
region, so moving means a new service.

On Render's free plan the API sleeps after 15 minutes without a request, and takes about a minute to
wake. Render often turns requests to a sleeping API away with a 502 (`x-render-routing: no-deploy`)
and wakes it only after several have come close together, which it does not document. Measured on
2026-12-28: three requests 20 seconds apart did nothing, and of the next four, about 4 seconds
apart, the last one woke it. On other days 60 requests, a second apart, did nothing. So the site and
the Uptime workflow keep knocking until it answers. A paid plan does not sleep.

Nobody has to use Zenith to keep it running:

- **API.** It calls its own public address every 5 minutes, so it does not fall asleep
  (`apps/server/src/keep-awake.ts`). If it ever does, Vercel opens `/wake` on the site once a day,
  which knocks until the API is up (`crons` in `vercel.json`).
- **Database.** Atlas pauses a free cluster after 30 days without activity. The API looks for emails
  to send every 5 minutes, which counts.
- **Free hours.** Render gives a workspace 750 free hours a month, and one API that never sleeps
  uses up to 744. A second free service in the same workspace that runs too would use them up, and
  Render then stops both until the next month. Keep the old one (`zenith`, in Oregon) suspended.

Merging to `main` deploys both. `railway.json` is left over from an earlier host and is not used.

## Environment variables

`packages/config/src/env.ts` is the full list, and the server refuses to start when one is wrong. Links in
emails start with `APP_URL`.

### Render (API)

| Variable                                | Notes                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------ |
| `MONGODB_URI`                           | Secret                                                                   |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`      | Secret, 32 characters or more, different. Changing them signs people out |
| `CLIENT_URL`, `APP_URL`, `CORS_ORIGINS` | The site's address. `CORS_ORIGINS` takes several, with commas            |
| `RESEND_API_KEY`, `EMAIL_FROM`          | The sender's domain has to be verified in Resend                         |
| `SKIP_EMAIL_VERIFICATION`               | `true` lets anyone sign up with any address. For testing only            |
| `SENTRY_DSN`                            | Optional. Turns on error reports                                         |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Optional. Turn on push notifications. The second one is secret           |
| `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | Optional. Requests per address in 15 minutes: everything, and sign-in    |

Make the two `VAPID` keys once, with `npx web-push generate-vapid-keys`, and keep them: with other keys,
everyone has to turn notifications off and on again on each device. Vercel needs neither of them, as the
site asks the API for the public one.

Leave `NODE_ENV` out. The start command sets it, and setting it on Render would make the build skip
packages it needs. Leave `REFRESH_COOKIE_DOMAIN` empty while site and API are on different domains.

### Vercel (site)

These are built into the site, so redeploy after a change. Never put a secret here.

| Variable                                        | Notes                                                      |
| ----------------------------------------------- | ---------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL` | The API's address                                          |
| `NEXT_PUBLIC_SITE_URL`                          | Optional. The site's address, if it is ever not the usual  |
| `NEXT_PUBLIC_SENTRY_DSN`                        | Optional. Turns on error reports from the browser          |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`          | Optional. The code from Google Search Console's `meta` tag |

## Knowing when something is wrong

- **Down.** The [Uptime](../.github/workflows/uptime.yml) workflow opens the site and the API twice
  an hour, or less often when GitHub is busy. When it fails, GitHub emails whoever last edited its
  schedule. GitHub stops the schedule after 60 days without a commit; the rest keeps running.
- **A bad release.** The [Smoke test](../.github/workflows/smoke.yml) workflow checks the live site
  after every deploy.
- **Errors.** With the Sentry variables set, Sentry emails about each new kind of error. Reports
  leave out names, emails, addresses and what people typed.
- **Slow.** Search Render's logs for `Slow HTTP request` (over 2 seconds). Page speed for people who
  accepted measuring is in Vercel under Speed Insights.

`/health/ready` says whether the API can reach its database.

## Database

Install the MongoDB Database Tools once (`brew install mongodb-database-tools`).

Save everything to one encrypted file:

```bash
MONGODB_URI='...' BACKUP_PASSPHRASE='...' npm run db:backup
```

Prove that it can be restored. This uses a throwaway database on your computer:

```bash
BACKUP_PASSPHRASE='...' npm run db:restore-test -- backups/<file>
```

After a disaster, restore into a **new, empty** database, look at it, then change `MONGODB_URI` on
Render:

```bash
RESTORE_URI='...' BACKUP_PASSPHRASE='...' npm run db:restore -- backups/<file>
```

The restore never replaces anything. Keep the passphrase in a password manager: without it the file
is useless, and that includes to you.

Backups do not run by themselves. This repository is public, so its workflows are no place for
copies of people's data. Atlas makes automatic backups on its paid plans.

## Undoing a release

- **Site:** in Vercel, open Deployments, pick the last good one and choose Promote to Production.
- **API:** in Render, open the service's Deploys and choose Rollback on the last good one.
- **Database:** changes should keep working with the version before. Take a backup before anything
  that rewrites or removes data.

## Before the first real users

- [ ] Verify the domain in Resend, send yourself an invite and a password reset, then set
      `SKIP_EMAIL_VERIFICATION=false`
- [ ] Fill in the blanks in Privacy and Terms, then let search engines in (see the comment in each)
- [ ] Set the Sentry variables, and turn on Web Analytics and Speed Insights in Vercel
- [ ] Verify the site in Google Search Console and submit `/sitemap.xml`
- [ ] Protect `main` on GitHub, and set Render to deploy after CI passes
- [ ] Take a backup and run the restore test on it
- [ ] Look at the spending limits in Vercel, Render, Atlas and Resend
