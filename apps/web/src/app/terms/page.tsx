import type { Metadata } from 'next';
import { LegalPage } from '@/components/layout/legal-page';

// Kept out of search until the blanks are filled in; then drop robots and add it to the sitemap.
export const metadata: Metadata = { title: 'Terms', robots: { index: false } };

const sections = [
  [
    'Using Zenith',
    [
      'Zenith is a shared task board for teams. By creating an account you agree to these terms. If you use it for a company, you agree for that company too.',
    ],
  ],
  [
    'Your account',
    [
      'Keep your password to yourself, and tell us if someone else gets into your account. You are responsible for what happens in it.',
    ],
  ],
  [
    'Your content',
    [
      'What you put in Zenith stays yours. You let us store it and show it to the people in your workspace so the product works. We claim no other rights to it.',
    ],
  ],
  [
    'Fair use',
    [
      "Don't use Zenith to break the law, to send spam through invites, or to get into workspaces you weren't invited to. Don't overload or probe the service.",
    ],
  ],
  [
    'Availability',
    [
      'We work to keep Zenith running, but it can be slow or down at times. After a quiet spell the server can take up to a minute to wake. Keep your own copy of anything critical.',
    ],
  ],
  [
    'Price',
    [
      'Zenith is free to use. If we add paid features, we will show you the price first, and you will not be charged unless you choose to pay.',
    ],
  ],
  [
    'Ending',
    [
      'You can stop using Zenith at any time. We may suspend an account that breaks these terms, and we tell you why when we can.',
    ],
  ],
  [
    'Liability',
    [
      'Zenith is provided as it is, without warranties. As far as the law allows, we are not liable for indirect losses, such as lost profits, lost business or lost data. Our total liability to you is limited to ₹1,000. Nothing here limits liability that the law does not allow us to limit.',
    ],
  ],
  [
    'Changes and contact',
    [
      'We post changes here and update the date at the top. Questions: mor.sahil05.28@gmail.com. These terms are governed by the laws of India. Courts in Sonipat, Haryana have jurisdiction..',
    ],
  ],
] as const;

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms."
      intro="Last updated 2026-12-22. The rules for using Zenith, kept short."
      sections={sections}
    />
  );
}
