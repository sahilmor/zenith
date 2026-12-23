/**
 * An address that is safe to send to analytics or error tracking: no reset or invite tokens, no
 * search text, and no ids that point at someone's board.
 */
export const cleanUrl = (url: string): string =>
  url.replace(/[?#].*$/, '').replace(/[a-f\d]{24}/gi, '[id]');
