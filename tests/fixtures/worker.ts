// A worker with made-up content, for the tests of the worker itself. Its pages are not the real
// ones, so that these tests say what the worker does and not what a page shows.
import { siteData } from '../../src/data/dataset.ts';
import { validate } from '../../src/data/validate.ts';
import type { Pages } from '../../src/shared/rendering.ts';
import { createWorker, type Content } from '../../src/worker/router.ts';
import { makeFiles } from './data.ts';

export const client = {
  firstPaint: '/assets/first-paint-1.js',
  styles: '/assets/styles-1.css',
  pageStyles: {},
  main: ['/assets/app-1.js'],
  islands: {},
};

const makeEntry = (name: string) => ({
  kind: 'Term',
  name,
  text: `About ${name}`,
  to: 'glossary',
  query: { q: name.toLowerCase() },
});

/** Has a page for "/", one with an id, and one that accepts a form. It finds a term for every word. */
export const pages: Pages = {
  findPage(path) {
    if (path === '/') return { pattern: '/', acceptsForm: false };
    if (/^\/form$/i.test(path)) return { pattern: '/form', acceptsForm: true };
    if (/^\/term\/./i.test(path)) return { pattern: '/term/:id', acceptsForm: false };
    return undefined;
  },
  renderPage({ pathname, search }, _data, now, { form }) {
    if (pathname !== pathname.toLowerCase())
      return { kind: 'redirect', to: pathname.toLowerCase() + search, permanent: true };
    if (pathname === '/term/moved') return { kind: 'redirect', to: '/', permanent: false };
    if (pathname === '/term/nope') return { kind: 'not-found' };
    return {
      kind: 'page',
      html: () => `<h1>₦ ${pathname} ${now.toISOString()} ${form?.get('q') ?? ''}</h1>`,
    };
  },
  renderNotFound: () => '<h1>Not found</h1>',
  renderProblem: (_url, _data, _now, _options, { message, requestId = '' }) =>
    `<h1>Problem</h1>${message} ${requestId}`,
  findEntries: (_data, words) => ({
    entries: words.split(' ').flatMap((name) => (name ? [makeEntry(name)] : [])),
    readAs: words.toLowerCase(),
  }),
  listPages: () => [{ addresses: ['/', '/form', '/term/a'] }],
};

export const makeWorker = (changes: Partial<Content> = {}) =>
  createWorker({
    data: siteData(validate(makeFiles())),
    version: 'test',
    files: {},
    pages,
    client,
    now: () => new Date('2025-04-02T10:00:00Z'),
    ...changes,
  });
