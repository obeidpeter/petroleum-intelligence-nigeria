// The page of a facility as the worker writes it. What to expect is read from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate } from '../../../../src/shared/format.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import { openSite, type Page } from '../site.ts';

const site = await openSite();
const { assets, layers, sources } = site.data;
const openAsset = ({ id }: Entity.Asset) => site.open(`/assets/${id}`);

/** The first record for which a test has something to look at. */
function firstAsset(fits: (asset: Entity.Asset) => unknown): Entity.Asset {
  const found = assets.find(fits);
  assert.ok(found, 'no record fits');
  return found;
}

/** The value beside a term of the facts. */
function fact(page: Page, term: string): string | undefined {
  const row = page.all('#facts dl > div').find((item) => page.text(page.one('dt', item)) === term);
  return row && page.text(page.one('dd', row));
}

test('the first screen says the kind, the status with its day, and what the facility is', async () => {
  const asset = firstAsset(({ statusAsOf }) => statusAsOf);
  const page = await openAsset(asset);
  assert.equal(page.text('h1'), asset.name);
  const kind = page.text('.assets-kind');
  assert.ok(kind.includes(layers.find(({ id }) => id === asset.layer)?.singular ?? '?'), kind);
  assert.ok(asset.statusAsOf && kind.includes(formatDate(asset.statusAsOf)), kind);
  assert.ok(asset.description.startsWith(page.text('main .lede')));
  assert.ok(page.text('main .top').includes(formatDate(asset.lastVerified)));
  assert.ok(page.text('main .top').includes(formatDate(asset.reviewBy)));
});

test('every record shows all of its evidence, and the source of every fact is in the table', async () => {
  for (const asset of assets) {
    const page = await openAsset(asset);
    const rows = page.all('#evidence tbody tr').map((row) => page.text(row));
    for (const { supports } of asset.evidence)
      assert.ok(
        rows.some((row) => row.includes(supports)),
        `${asset.id}: ${supports}`,
      );
    const used = [
      asset.capacity?.source,
      asset.location.source,
      ...asset.evidence.map((item) => item.source),
    ];
    for (const id of used)
      if (id)
        assert.ok(page.all(`#evidence a[href="/sources/${id}"]`).length, `${asset.id}: ${id}`);
    const count = rows.length === 1 ? 'One document' : `${rows.length} documents`;
    assert.ok(page.text('main .top').includes(count), `${asset.id}: ${count}`);
  }
});

test('a document has the day it reports, or what it says about its own date', async () => {
  const asset = firstAsset(({ evidence }) => evidence.some(({ date }) => !date));
  const page = await openAsset(asset);
  const undated = asset.evidence.find(({ date }) => !date);
  const published = sources.find(({ id }) => id === undated?.source)?.published;
  assert.ok(published && page.text('#evidence').includes(published));
});

test('what the sources do not say is named, and a capacity has its basis and its source', async () => {
  const bare = await openAsset(firstAsset(({ operator, capacity }) => !operator && !capacity));
  assert.equal(fact(bare, 'Operator'), 'Not stated in the sources');
  assert.equal(fact(bare, 'Capacity'), undefined);
  const asset = firstAsset(({ capacity }) => capacity);
  const text = fact(await openAsset(asset), 'Capacity') ?? '';
  assert.ok(asset.capacity && text.includes(asset.capacity.basis), text);
  assert.ok(text.includes(formatDate(asset.capacity.asOf)), text);
  const unknown = await openAsset(firstAsset(({ status }) => status === 'not-stated'));
  assert.match(fact(unknown, 'Status') ?? '', /does not mean closed/);
});

test('a position is no more exact than it is known', async () => {
  const placesOf = (page: Page) =>
    [...(fact(page, 'Position') ?? '').matchAll(/\d+(?:\.(\d+))?° [NSEW]/g)].map(
      ([, digits = '']) => digits.length,
    );
  const kinds = { site: 3, locality: 2, region: 1 };
  for (const [precision, most] of Object.entries(kinds)) {
    const page = await openAsset(firstAsset((asset) => asset.precision === precision));
    const digits = placesOf(page);
    assert.equal(digits.length, 2, precision);
    for (const count of digits) assert.ok(count <= most, precision);
  }
  // The point of a line is only where its mark stands on the map.
  assert.deepEqual(placesOf(await openAsset(firstAsset(({ route }) => route))), []);
});

test('no other name differs from another one only in capitals and signs', async () => {
  const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
  for (const asset of assets) {
    const text = fact(await openAsset(asset), 'Also known as');
    const shown = [asset.name, ...(text?.split(', ') ?? [])].map(plain);
    assert.equal(new Set(shown).size, shown.length, asset.id);
    for (const alias of asset.aliases) assert.ok(shown.includes(plain(alias)), alias);
  }
});

test('the sector is explained where people use another word', async () => {
  const sector = async (fits: (asset: Entity.Asset) => boolean) =>
    fact(await openAsset(firstAsset(fits)), 'Sector') ?? '';
  const refinery = await sector((asset) => asset.layer === 'refinery');
  assert.match(refinery, /^Midstream\. People often call a refinery downstream\./);
  assert.match(await sector((asset) => asset.sector === 'Power'), /It is no sector of the Act\./);
  for (const { sector: name } of assets)
    if (name !== 'Power')
      assert.match(
        await sector((asset) => asset.sector === name),
        /The regulator is NUPRC|The regulator is NMDPRA/,
      );
});

test('a record links the states it lies in, and one at sea says that it lies in none', async () => {
  const shared = firstAsset(({ states }) => states.length > 1);
  const page = await openAsset(shared);
  for (const id of shared.states) assert.ok(page.all(`#facts a[href="/states/${id}"]`).length, id);
  const sea = await openAsset(firstAsset(({ offshore, states }) => offshore && !states.length));
  assert.match(fact(sea, 'Place') ?? '', /lies in no state/);
});

test('others of the kind stand below the connected ones, and none stands twice', async () => {
  for (const asset of assets) {
    const page = await openAsset(asset);
    const shown = page
      .all('#others .record-entry a[href^="/assets/"], #others li a[href^="/assets/"]')
      .map((link) => (link.attribs['href'] ?? '').slice('/assets/'.length));
    assert.equal(new Set(shown).size, shown.length, asset.id);
    for (const id of asset.related ?? []) assert.ok(shown.includes(id), `${asset.id}: ${id}`);
    assert.ok(!shown.includes(asset.id));
  }
});

test('the link to all of the kind says as many as the list then shows', async () => {
  for (const fits of [
    ({ offshore }: Entity.Asset) => offshore,
    ({ layer }: Entity.Asset) => layer === 'depot',
    ({ states }: Entity.Asset) => states.length > 1,
  ]) {
    const page = await openAsset(firstAsset(fits));
    const link = page.one('#others .assets-all a');
    const count = /^All (\d+) /.exec(page.text(link))?.[1];
    const list = await site.open(link.attribs['href'] ?? '');
    assert.ok(count && list.text('main').includes(`${count} of ${assets.length}`), page.text(link));
  }
});

test('the way on from a facility is the business of its kind', async () => {
  const stations = assets.filter(({ layer }) => layer === 'cng');
  assert.ok(stations.length);
  for (const asset of stations) {
    const page = await openAsset(asset);
    const [route] = page.all('#next a[href^="/business/"]').map(({ attribs }) => attribs['href']);
    assert.equal(route, '/business/cng-refuelling', asset.id);
  }
});

test('the small map is one link to the large one, and says what its mark stands for', async () => {
  for (const precision of ['site', 'region'] as const) {
    const asset = firstAsset((other) => other.precision === precision);
    const page = await openAsset(asset);
    const link = page.one('.map-view-link');
    assert.equal(link.attribs['href'], `/map?asset=${asset.id}`);
    assert.equal(page.all('.map-view-picture', link).length, 1);
    // Nothing here has to start, and the credits stand once, at the foot of the page.
    assert.equal(page.all('[data-island^="map"], [data-island*="live"]').length, 0);
  }
});

test('a check that is overdue is called so', async () => {
  const [asset] = [...assets].sort((a, b) => a.reviewBy.localeCompare(b.reviewBy));
  assert.ok(asset);
  const later = await openSite({ today: `${Number(asset.reviewBy.slice(0, 4)) + 1}-01-01` });
  assert.match((await later.open(`/assets/${asset.id}`)).text('main .top'), /Was due by/);
  assert.doesNotMatch((await openAsset(asset)).text('main .top'), /Was due by/);
});

test('the address without a record leads to the list of all facilities', async () => {
  const { status, headers } = await site.fetch('/assets');
  assert.deepEqual([status, headers.get('location')], [303, '/map?view=list']);
});

test('nothing offers to take a report', async () => {
  const page = await openAsset(firstAsset(() => true));
  assert.match(page.text('#cite'), /no public contact address and cannot take reports/);
  assert.equal(page.all('main a[href^="mailto:"], main form').length, 0);
});
