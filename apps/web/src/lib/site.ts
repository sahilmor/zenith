/** The address people and search engines use. The bare domain redirects here. */
export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.zenithtasks.space'
).replace(/\/$/, '');

export const siteDescription =
  'Zenith is a shared task board for small teams. One board per project: move a card and it moves for everyone, right away. Assign it, date it, discuss it.';
