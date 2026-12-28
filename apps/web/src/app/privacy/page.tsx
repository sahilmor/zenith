import type { Metadata } from 'next';
import { LegalPage } from '@/components/layout/legal-page';

// Kept out of search until the blanks are filled in; then drop robots and add it to the sitemap.
export const metadata: Metadata = { title: 'Privacy', robots: { index: false } };

const sections = [
  [
    'What we keep',
    [
      'Your account: your name, your email address, and your password, which is stored only as a one-way hash, never as the password itself.',
      'Your work: workspaces, projects, cards, subtasks and comments, with who made or changed them and when.',
      'If you turn on notifications on a phone or computer: the address its browser gives us to send them to. We delete it when you turn them off or sign out there.',
    ],
  ],
  [
    'Why we keep it',
    [
      'To sign you in, to show your boards to the people you work with, to notify you inside Zenith, and to send emails: invites, email checks, password resets, and news about your cards. You can turn the news off in your account or from any of those emails. For the morning email we also keep your time zone.',
    ],
  ],
  [
    'Who can see it',
    [
      'Only people in your workspace, as their role allows. Owners and admins see who the members are and what role each one has.',
    ],
  ],
  [
    'Where it is stored',
    [
      'The website runs on Vercel and the server on Render. Data is stored in MongoDB Atlas. Emails are sent through Resend. Notifications go through the maker of your browser, such as Google, Apple, Mozilla or Microsoft, encrypted so that only your device can read them. Each of them handles data so that Zenith can run.',
    ],
  ],
  [
    'In your browser',
    [
      "Zenith sets one cookie to keep you signed in, and keeps your session and display settings in your browser's storage. Signing out ends the session. There are no advertising or tracking cookies.",
    ],
  ],
  [
    'What we measure',
    [
      'Only if you accept: which pages are visited, from which country and kind of device, and how fast they load. Vercel counts this for us without cookies, and we remove ids and links from the addresses first. Change your answer any time with Cookie settings at the bottom of this page.',
      'If something breaks, the app may send us an error report: what failed and on which page, without your name, your email or anything from your boards. Sentry handles those for us.',
      'The server keeps a short log of requests, with the network address they came from, to spot faults and stop abuse.',
    ],
  ],
  [
    'Keeping and deleting',
    [
      'Your data stays while your account is active. You can delete cards and projects, and leave workspaces, at any time.',
      'To delete your account, email mor.sahil05.28@gmail.com, We remove it within 3 days.',
    ],
  ],
  [
    'Changes',
    [
      'If this page changes in a way that matters to you, we say so inside Zenith before the change takes effect.',
    ],
  ],
  [
    'Contact',
    ['Zenith, Gohana, Haryana, 131301. Questions about your data: mor.sahil05.28@gmail.com'],
  ],
] as const;

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy."
      intro="Last updated 2026-12-28. What Zenith keeps about you, why, and who can see it, in plain words."
      sections={sections}
    />
  );
}
