// What the search page shows for the words that people type. The site is opened with the pages that
// only test builds have, so that every record is found although its page may not be built yet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { statusText } from '../../../../src/shared/asset-words.ts';
import { nextDates } from '../../../../src/shared/calendar.ts';
import { latestPeriod } from '../../../../src/shared/freshness.ts';
import { formatDateRange, formatQuantity } from '../../../../src/shared/format.ts';
import { linkAddress } from '../../../../src/shared/links.ts';
import { listMeasures } from '../../../../src/shared/measures.ts';
import { formatPeriod } from '../../../../src/shared/periods.ts';
import { examples } from '../../../../src/web/pages/search/examples.ts';
import { resultKinds, type ResultKind } from '../../../../src/web/lib/result-kinds.ts';
import { firstSentence } from '../../../../src/web/lib/text.ts';
import { openSite, type Page } from '../site.ts';

const { open, data, pages, today } = await openSite({ extraPages: 'tests/fixtures/pages' });
const search = (words: string, kind = '') => open(linkAddress('search', { q: words, kind }));
const find = <Item extends { id: string }>(items: readonly Item[], id: string): Item => {
  const item = items.find((each) => each.id === id);
  assert.ok(item, id);
  return item;
};
/** The first section with a result: a thing that the words name, or a subject without a page. */
const first = (page: Page) => page.all('main section.sec')[0] ?? assert.fail('no section');
const titles = (page: Page) => page.all('main h2').map((title) => page.text(title));

/** What people type, and the record that has to come first. */
const typed: Record<string, string> = {
  // Everyday words
  light: 'map/power',
  NEPA: 'map/power',
  'cooking gas': 'glossary/lpg-lng',
  'black oil': 'glossary/fuel-oil',
  'diesel licence': 'business/filling-station',
  fuel: 'glossary/petrol',
  kero: 'glossary/kerosene',
  'gas plant licence': 'business/lpg-refilling-plant',
  'filling station': 'glossary/retail-outlet',
  DPR: 'glossary/dpr',
  'local content': 'glossary/nigerian-content',
  'fuel scarcity': 'explore/petrol-supply',
  'bush refinery': 'glossary/crude-theft',
  'tank farm': 'glossary/depot',
  // Misspelt, or written in another way
  condesate: 'explore/condensate',
  condensat: 'explore/condensate',
  kerosine: 'glossary/kerosene',
  bitumin: 'glossary/bitumen',
  'filing station': 'glossary/retail-outlet',
  fillingstation: 'glossary/retail-outlet',
  'dangoti refinery': 'assets/dangote',
  'port harcort': 'assets/port-harcourt',
  'licencing round': 'licensing',
  refineries: 'map/refinery',
  'PORT-HARCOURT': 'assets/port-harcourt',
  // Places and companies
  bonny: 'glossary/bonny-light',
  warri: 'assets/warri-refinery',
  lagos: 'states/lagos',
  abuja: 'states/fct',
  rivers: 'states/rivers',
  dangote: 'assets/dangote',
  egina: 'assets/egina',
  egbin: 'assets/egbin-power-station',
  nlng: 'assets/nigeria-lng',
  'AKK pipeline': 'assets/akk',
  chevron: 'assets/escravos-terminal',
  NNPC: 'glossary/nnpc',
  NUPRC: 'glossary/nuprc',
  // Figures, rules, abbreviations and questions
  'crude oil price': 'explore/price-crude',
  'petrol imports': 'explore/petrol-imports',
  rigs: 'explore/rigs-active',
  mmscf: 'glossary/mmscf',
  'what is mmscf': 'glossary/mmscf',
  PIA: 'glossary/petroleum-industry-act',
  HCDT: 'glossary/host-community-development-trust',
  OGISP: 'glossary/service-permit',
  MDOGISP: 'glossary/midstream-downstream-service-permit',
  'NMDPRA service permit': 'glossary/midstream-downstream-service-permit',
  'service permit': 'guide/pia-service-permits',
  'gas flaring penalty': 'glossary/flare-penalty',
  royalty: 'glossary/royalty',
  'bid round': 'glossary/licensing-round',
  '2a127': 'licensing/ppl-2a127',
  'how do I open a filling station': 'glossary/retail-outlet',
  // Single letters
  q: 'assets/qua-iboe-terminal',
  z: 'states/zamfara',
};

test('the words that people type find what they mean', () => {
  assert.ok(Object.keys(typed).length >= 50);
  const wrong = Object.entries(typed).flatMap(([words, to]) => {
    const [entry] = pages.findEntries(data, words).entries;
    return entry?.to === to ? [] : [`${words}: ${entry?.to ?? 'nothing'} instead of ${to}`];
  });
  assert.deepEqual(wrong, []);
});

test('all of these words give a page that can be read', async () => {
  for (const words of [...Object.keys(typed), 'a', 'b', 'gas', 'oil', 'xyz', '?!', '"<b>&', '💡']) {
    const page = await search(words);
    assert.ok(titles(page).length, words);
    assert.equal(page.one('#search-words').attribs['value'], words);
    assert.doesNotMatch(page.text('main'), /undefined|NaN|null|\[object/, words);
    const ids = page.all('[id]').map(({ attribs }) => attribs['id']);
    assert.equal(new Set(ids).size, ids.length, words);
    assert.ok(page.text('title').length <= 65, page.text('title'));
    const { content = '' } = page.one('meta[name="description"]').attribs;
    assert.ok(content.length > 20 && content.length <= 160, content);
  }
});

// ---------- What the words name ----------

test('a figure comes first with its newest value, and with its definition', async () => {
  const page = await search('condensate');
  const { months, unit, digits } = find(listMeasures(data), 'condensate');
  const period = latestPeriod(months) ?? '';
  const { value, status } = months.find((month) => month.period === period) ?? {};
  const text = page.text(first(page));
  assert.ok(text.startsWith('Condensate'));
  assert.ok(text.includes(firstSentence(find(data.glossary, 'condensate').definition)));
  assert.ok(
    text.includes(`${formatQuantity(value ?? 0, unit, digits)} in ${formatPeriod(period)}`),
    text,
  );
  assert.match(text, new RegExp(status ?? ''));
  const links = page.all('.button', first(page)).map(({ attribs }) => attribs['href']);
  assert.deepEqual(links, [linkAddress('explore/condensate'), '/glossary/condensate']);
  assert.equal(titles(page).filter((title) => title === 'Condensate').length, 1);
});

test('each of the two service permits comes with its regulator, its field and its fees', async () => {
  for (const [words, regulator, field, table] of [
    ['OGISP', 'NUPRC', 'upstream', 'nuprc-service-permits'],
    ['MDOGISP', 'NMDPRA', 'midstream', 'nmdpra-service-permits'],
  ] as const) {
    const page = await search(words);
    assert.match(
      page.text(first(page)),
      new RegExp(`\\(${words}\\) is ${regulator}’s permit for .*${field}`),
    );
    const links = page.all('.button', first(page)).map(({ attribs }) => attribs['href']);
    assert.ok(links.includes(linkAddress(`fees/${table}`)), links.join());
  }
});

test('a place, a state, a business and a date come with their answer', async () => {
  const place = find(data.assets, 'dangote');
  const station = find(data.routes, 'filling-station');
  const event = find(data.calendar, 'monthly-royalty-return');
  const [next] = nextDates(event, today);
  assert.ok(next);
  for (const [words, name, parts] of [
    ['dangote refinery', place.name, [place.geography, place.operator, 'On the map']],
    ['rivers', 'Rivers State', [find(data.states, 'rivers').capital]],
    ['diesel licence', station.name, [station.promise, 'Licence to operate']],
    [event.title, event.title, [formatDateRange(next.date, next.endDate)]],
  ] as const) {
    const page = await search(words);
    const text = page.text(first(page));
    assert.ok(text.startsWith(name), `${words}: ${text}`);
    for (const part of parts) assert.ok(text.includes(part ?? '?'), `${words}: ${part}`);
  }
});

test('a word with an everyday meaning says so, and what else it can mean stands beside it', async () => {
  const light = await search('Light');
  assert.match(light.text('main'), /“light” is electricity/);
  const [first, ...others] = titles(light);
  assert.equal(first, find(data.layers, 'power').label);
  assert.ok(others.includes(find(data.glossary, 'bonny-light').term));
  assert.match((await search('NEPA')).text('main'), /old name for the electricity company/);
  assert.doesNotMatch((await search('Bonny Light')).text('main'), /everyday speech/);
});

test('a permit is found by its short name, with its whole definition, its section and its fees', async () => {
  for (const words of ['OGISP', 'MDOGISP']) {
    const { definition = '' } = data.glossary.find(({ aliases }) => aliases.includes(words)) ?? {};
    assert.ok(definition, words);
    const page = await search(words);
    assert.ok(page.text(first(page)).includes(definition), words);
    assert.ok(titles(page).includes(find(data.guide, 'pia-service-permits').title), words);
    const [group] = page.all('#results h3');
    assert.ok(group && page.text(group).startsWith('Fees'), words);
  }
});

test('the examples on the page without words each name one thing', async () => {
  const page = await open('/search');
  const links = page.all('#examples .body a').map((link) => link.attribs['href']);
  assert.deepEqual(
    links,
    examples.map(({ words }) => linkAddress('search', { q: words })),
  );
  for (const { words } of examples) {
    const { named, entries } = pages.findEntries(data, words);
    assert.ok(named >= 1 && entries[0]?.kind !== 'Not on this site', words);
  }
});

// ---------- A kind of facility and a status ----------

test('words for a kind of facility and a status list the facilities, and count the others', async () => {
  const working = ['which refineries work', 'working refineries', 'refineries still running'];
  const shut = ['refineries that are not working', 'shut refineries', 'refineries that don’t work'];
  const named = {
    ...Object.fromEntries(working.map((words) => [words, ['refinery', 'operating']])),
    ...Object.fromEntries(shut.map((words) => [words, ['refinery', 'idle']])),
    'power stations under construction': ['power', 'under-construction'],
    'planned LNG plants': ['lng', 'planned'],
    'active oil fields': ['field', 'operating'],
    'terminals operating in Rivers State': ['terminal', 'operating', 'rivers'],
  };
  for (const [words, [layer = '', status = '', state]] of Object.entries(named)) {
    const page = await search(words);
    const all = data.assets.filter(
      (asset) => asset.layer === layer && (!state || asset.states.includes(state)),
    );
    const found = all.filter((asset) => asset.status === status);
    assert.ok(found.length > 0 && found.length < 30, words);
    assert.equal(first(page).attribs['id'], 'by-status', words);
    const list = page.all('#by-status li');
    assert.equal(list.length, Math.min(found.length, 12), words);
    for (const item of list) {
      const name = page.text(page.one('a', item));
      const asset = found.find((each) => each.name === name);
      assert.ok(asset, `${words}: ${name}`);
      assert.ok(page.text(item).includes(statusText(asset)), page.text(item));
    }
    const says = page.text('#by-status .sec-head p');
    if (found.length < all.length)
      assert.ok(says.startsWith(`${found.length} of the ${all.length} `), says);
    else assert.ok(says.startsWith(`All ${all.length} `), says);
    // The map and its list show the same ones.
    for (const link of page.all('#by-status .button')) {
      const { searchParams } = new URL(link.attribs['href'] ?? '', 'https://site.example');
      assert.deepEqual(
        ['layers', 'status', 'state'].map((name) => searchParams.get(name)),
        [layer, status, state ?? null],
        words,
      );
    }
  }
});

test('without a facility that has the status, it is said what is known', async () => {
  const says = async (words: string) => {
    const page = await search(words);
    page.none('#by-status li', words);
    return page.text('#by-status .sec-head p');
  };
  assert.equal(
    await says('working refineries in Kaduna'),
    'The only refinery on the map in Kaduna is reported as not running.',
  );
  // For most depots the sources do not say whether they run, and that is not a "no".
  assert.match(await says('which depots are open'), /for \d+ the sources state no status\.$/);
});

test('who wants to open or run a facility gets no list of the ones that run', async () => {
  for (const words of ['open a depot', 'how to run a gas plant', 'refinery operations', 'refinery'])
    (await search(words)).none('#by-status', words);
});

test('every place says its status', async () => {
  const page = await search('refinery', 'place');
  const items = page.all('#results li');
  assert.ok(items.length > 10);
  for (const item of items) {
    const id = page.one('a', item).attribs['href']?.split('/').at(-1) ?? '';
    const asset = find(data.assets, id);
    assert.ok(page.text(item).includes(statusText(asset)), page.text(item));
  }
});

// ---------- The other results ----------

test('the results stand by kind, each kind with its count and a link to all', async () => {
  const words = 'gas';
  const { entries, named } = pages.findEntries(data, words);
  const counts = new Map<string, number>();
  for (const { kind } of entries.slice(named)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  counts.delete('Not on this site');
  const page = await search(words);
  const groups = page.all('#results .search-results-group');
  assert.equal(groups.length, counts.size);
  assert.ok(counts.size > 5);
  for (const [at, [kind, count]] of [...counts].entries()) {
    const group = groups[at];
    assert.ok(group);
    const shown = count > 5 ? 4 : count;
    const title = `${resultKinds[kind as ResultKind]}, ${shown < count ? `${shown} of ` : ''}${count}`;
    assert.equal(page.text(page.one('h3', group)), title);
    assert.equal(page.all('li', group).length, shown);
    const [all] = page.all('.button', group);
    assert.equal(all !== undefined, shown < count, title);
    if (!all) continue;
    assert.equal(page.text(all), `Show all ${count}`);
    const list = await open(all.attribs['href'] ?? '');
    assert.equal(list.all('#results li').length, Math.min(count, 100));
    assert.equal(list.text('#results').includes('These are the first 100.'), count > 100);
    assert.ok(list.all(`a[href="${linkAddress('search', { q: words })}"]`).length);
  }
});

test('a result says why it is one', async () => {
  const page = await search('condensate', 'guide');
  for (const item of page.all('#results li')) {
    const marked = page.all('b', item).map((word) => page.text(word).toLowerCase());
    const name = page.text(page.one('a', item)).toLowerCase();
    assert.ok(name.includes('condensate') || marked.some((word) => word.startsWith('condensate')));
  }
});

test('a corrected spelling and a part of the words are said', async () => {
  assert.match((await search('condesate')).text('main'), /the results for “condensate”/);
  assert.match((await search('dangote price')).text('#results'), /No page has all of these words/);
  assert.doesNotMatch((await search('condensate')).text('main'), /spelt|No page has all/);
});

// ---------- Nothing found ----------

test('a subject that is not on this site is named, with the closest that is', async () => {
  const subject = data.topics.find(({ aliases }) => aliases.includes('petrol price'));
  assert.ok(subject);
  for (const words of ['petrol price', 'petrol price today', 'jobs in NNPC', 'weather']) {
    const page = await search(words);
    assert.match(titles(page)[0] ?? '', /^Not on this site: /, words);
    assert.ok(page.all('.button', first(page)).length, words);
  }
  const text = (await search('petrol price')).text('main');
  assert.ok(text.includes(subject.label) && text.includes(subject.reason));
});

test('otherwise the nearest names, what the site covers and the assistant are offered', async () => {
  const nothing = await search('kilishi');
  assert.deepEqual(titles(nothing), ['Nothing found for “kilishi”']);
  assert.ok(nothing.all(`main a[href="${linkAddress('guide/about-coverage')}"]`).length);
  assert.doesNotMatch(nothing.text('main'), /Did you mean/);

  const close = await search('condansayt');
  assert.match(close.text('#results'), /Did you mean/);
  assert.ok(close.all('#results a[href="/search?q=Condensate"]').length);
});

test('the words can go on to the assistant, in the body of a form and in no address', async () => {
  const offers = (page: Page) =>
    page.all('main form[method="post"]').map((form) => {
      assert.equal(form.attribs['action'], linkAddress('ask'));
      const { attribs } = page.all('button[name="q"]', form)[0] ?? {};
      return attribs?.['value'];
    });
  const question = 'why is light & fuel bad?';
  const asked = await search(question);
  assert.deepEqual(offers(asked), [question]);
  // A question is offered above the results, and other words in the margin.
  assert.equal(asked.all('main .top form[method="post"]').length, 1);
  const words = await search('petrol price');
  assert.deepEqual(offers(words), ['petrol price']);
  assert.equal(words.all('main .top form[method="post"]').length, 0);
  for (const page of [asked, words]) page.none('main a[href*="/ask?"], main a[href*="/ask#"]');
});

// ---------- The address ----------

test('a kind that does not exist is said, and all results are shown', async () => {
  const page = await search('gas', 'nonsense');
  assert.match(page.text('main'), /nonsense/);
  assert.ok(page.all('#results h3').length > 3);
});

test('a kind without results leads back to every kind', async () => {
  const page = await search('zamfara', 'fee');
  assert.deepEqual(titles(page), ['Nothing found for “zamfara”']);
  assert.ok(page.all('#results a[href="/search?q=zamfara"]').length);
});

test('very long words are cut and still give a page', async () => {
  const page = await search('condensate '.repeat(50));
  assert.ok((page.one('#search-words').attribs['value'] ?? '').length <= 100);
});
