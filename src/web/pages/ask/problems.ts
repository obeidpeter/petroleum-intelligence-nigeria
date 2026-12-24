import type { Problem } from './talk.ts';

/** What the page says when no answer came. */
export const problems: Readonly<Record<Problem, readonly [title: string, more: string]>> = {
  offline: ['There is no connection to this site.', 'Your question is kept.'],
  late: ['The answer did not come in time.', 'Your question is kept.'],
  broken: ['This site could not answer just now.', 'Your question is kept.'],
  unreadable: [
    'The answer came in a form that this page cannot show.',
    'The site may have changed since you opened the page. Your question is kept.',
  ],
  left: ['You left the page before the answer came.', 'Your question is kept.'],
};
