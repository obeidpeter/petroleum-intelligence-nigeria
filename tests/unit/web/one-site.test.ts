// The same thing has the same name, figure and source wherever a reader meets it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { openSite, textOf, type Page } from './site.ts';

const { open, pages, data } = await openSite();
const everyPage = pages.listPages(data);

/** What a page says about one figure. */
interface Said {
  value: string;
  month: string;
  source: string;
}

/** The newest figures of the start page, by the id of the measure. */
const figuresOf = (home: Page): Map<string, Said> =>
  new Map(
    home.all('.key-figures tbody tr').map((row) => {
      const about = home.one('.key-figures-month', row);
      const source = home.text(home.one('a', about));
      const link = home.one('.key-figures-name > a', row).attribs['href'] ?? '';
      return [
        new URLSearchParams(link.split('?')[1]).get('s') ?? '',
        {
          value: home.text(home.one('.figure-value', row)),
          month: textOf(about).replace(source, '').trim(),
          source,
        },
      ];
    }),
  );

test('a newest figure is the same on the start page, in the catalogue and in the search', async () => {
  const figures = figuresOf(await open('/'));
  assert.ok(figures.size);
  for (const [id, said] of figures) {
    const own = await open(`/catalogue/${id}`);
    const [month, source] = own.all('.catalogue-newest .figure-about').map(textOf);
    const value = own.text('.catalogue-newest .figure-value');
    assert.deepEqual({ value, month, source }, said, `/catalogue/${id}`);

    const found = await open(`/search?q=${encodeURIComponent(own.text('h1'))}`);
    const [first] = found.all('main section');
    assert.ok(first);
    const text = textOf(first);
    assert.ok(text.includes(`${said.value} in ${said.month}`), `${id} in the search: ${text}`);
    assert.ok(text.includes(said.source), `the source of ${id} in the search: ${text}`);

    const explorer = await open(`/explore?s=${id}`);
    assert.ok(explorer.text('main').includes(said.value), `/explore?s=${id}`);
  }
});

test('a page that leads on says so in the same words', async () => {
  let found = 0;
  for (const { id, addresses } of everyPage) {
    const page = await open(addresses.at(-1) ?? '/');
    const last = page.all('main section').at(-1);
    const [heading] = last ? page.all('h2', last) : [];
    // Lists of the next steps stand in the last section of a page, except below the map.
    if (!heading || !last || !page.all('.link-list-steps', last).length || id === 'map') continue;
    assert.equal(textOf(heading), 'Where to go from here', id);
    found++;
  }
  assert.ok(found > 1);
});
