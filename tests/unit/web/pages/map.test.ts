import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate } from '../../../../src/shared/format.ts';
import { openSite } from '../site.ts';

const site = await openSite();
const { assets, layers, sources, states } = site.data;
type Asset = (typeof assets)[number];
const find = (fits: (asset: Asset) => boolean): Asset => {
  const found = assets.find(fits);
  assert.ok(found);
  return found;
};
const nameOf = (list: readonly { id: string; name: string }[], id: string) =>
  list.find((item) => item.id === id)?.name ?? '';
/** What the script on the page starts with. */
const propsOf = (page: Awaited<ReturnType<typeof site.open>>) =>
  JSON.parse(page.text('main script[type="application/json"]')) as {
    start: Record<string, unknown>;
    still: unknown;
  };

const start = await site.open('/map');

test('without a script the page has the picture, the filters as a form and every facility', () => {
  assert.equal(
    start.one('main form[aria-label="Filter the facilities"]').attribs['action'],
    '/map#map-results',
  );
  start.one('#map-results');
  assert.ok(start.all('.map-place svg').length > 0);
  const links = start.all('ul[aria-label="Facilities"] a').map(({ attribs }) => attribs['href']);
  assert.deepEqual(links.toSorted(), assets.map(({ id }) => `/map?asset=${id}`).toSorted());
});

test('the layers are the legend: each with its count and a box', () => {
  for (const { id, label } of layers) {
    const box = start.one(`input[name="layers"][value="${id}"]`);
    assert.ok('checked' in box.attribs, id);
    const row = start.all('.map-layers label').find((item) => start.all('input', item)[0] === box);
    assert.ok(row);
    assert.ok(start.text(row).includes(label));
    const count = assets.filter(({ layer }) => layer === id).length;
    assert.match(start.text(row), new RegExp(`${count}$`), id);
  }
});

test('the page says that it is a selection, that marks show towns and that lines are drawn', () => {
  const text = start.text('main');
  assert.match(text, /not a full list/);
  assert.match(text, /Most marks show a town or an area/);
  assert.match(text, /pipeline is a line drawn through the places that its sources name/);
});

test('a record says its status with the day, how exact its place is, and what supports it', async () => {
  const chosen = [
    find(({ capacity }) => capacity !== undefined),
    find(({ status }) => status === 'not-stated'),
    find(({ operator }) => operator === undefined),
    find(({ route }) => route !== undefined),
    find(({ offshore, states: own }) => offshore && own.length === 0),
  ];
  for (const asset of chosen) {
    const page = await site.open(`/map?asset=${asset.id}`);
    const text = page.text('#map-record');
    assert.equal(page.text('#map-record h2'), asset.name);
    for (const part of [asset.geography, asset.description, asset.precisionNote])
      assert.ok(text.includes(part.replace(/\s+/g, ' ')), `${asset.id}: ${part}`);
    if (asset.statusAsOf) assert.ok(text.includes(`as of ${formatDate(asset.statusAsOf)}`));
    else assert.match(text, /No clear status in the sources\. That does not mean closed\./);
    assert.ok(text.includes(asset.operator ?? 'OperatorNot stated in the sources'), asset.id);
    if (asset.capacity) {
      assert.ok(text.includes(asset.capacity.unit) && text.includes(asset.capacity.basis));
      assert.ok(text.includes(`As of ${formatDate(asset.capacity.asOf)}`));
    } else assert.ok(!text.includes('Capacity'));
    for (const state of asset.states) assert.ok(text.includes(nameOf(states, state)));
    if (!asset.states.length) assert.match(text, /None, it is offshore/);
    for (const { source, supports } of asset.evidence) {
      const url = sources.find(({ id }) => id === source)?.url;
      assert.ok(page.all('#map-record a').some(({ attribs }) => attribs['href'] === url));
      assert.ok(text.includes(supports.replace(/\s+/g, ' ')), `${asset.id}: ${supports}`);
    }
    page.one(`#map-record a[href="/assets/${asset.id}"]`);
    // It is the one that is marked in the list and on the map.
    assert.match(page.text('ul[aria-label="Facilities"] a[aria-current]'), new RegExp('^.'));
    assert.equal(
      page.one('ul[aria-label="Facilities"] a[aria-current]').attribs['href'],
      `/map?asset=${asset.id}`,
    );
  }
});

test('a record that the filters hide is said, with the way to show it', async () => {
  const asset = find(({ layer }) => layer !== layers[0]?.id);
  const page = await site.open(`/map?asset=${asset.id}&layers=${layers[0]?.id}`);
  assert.equal(page.text('#map-record h2'), asset.name);
  assert.match(page.text('#map-record'), /The filters leave it out of the list and off the map\./);
  assert.equal(page.all('ul[aria-label="Facilities"] a[aria-current]').length, 0);
  assert.ok(
    page
      .all('#map-record a')
      .some(
        (link) =>
          page.text(link) === 'Clear the filters' &&
          link.attribs['href'] === `/map?asset=${asset.id}`,
      ),
  );
});

test('a filter keeps the facility that is open, and a facility keeps the filters', async () => {
  const [state = ''] = find(({ states: own }) => own.length === 1).states;
  const asset = find(({ states: own }) => own.includes(state));
  const page = await site.open(`/map?state=${state}&asset=${asset.id}`);
  assert.equal(page.one('main form input[name="asset"]').attribs['value'], asset.id);
  const own = assets.filter(({ states: list }) => list.includes(state));
  const links = page
    .all('ul[aria-label="Facilities"] a')
    .map(({ attribs }) => attribs['href'] ?? '');
  assert.deepEqual(
    links.filter((link) => !link.startsWith('#')).toSorted(),
    own.map(({ id }) => `/map?asset=${id}&state=${state}`).toSorted(),
  );
  // After the name that is open, the way to what the record says, past all the other names.
  const at = links.indexOf(`/map?asset=${asset.id}&state=${state}`);
  assert.equal(links[at + 1], '#map-record');
  assert.match(page.text('#map-count'), new RegExp(`^${own.length} of `));
});

test('each status leads to the facilities that have it, and the count stays where it was', async () => {
  const statuses = [...new Set(assets.map(({ status }) => status))];
  const hrefs = start.all('#map-record a').map(({ attribs }) => attribs['href']);
  for (const status of statuses) {
    assert.ok(hrefs.includes(`/map?status=${status}`), status);
    const page = await site.open(`/map?view=list&status=${status}`);
    const count = assets.filter((asset) => asset.status === status).length;
    assert.equal(page.all('main table tbody tr').length, count, status);
    assert.equal(page.one('#map-status option[selected]').attribs['value'], status);
  }
  const page = await site.open('/map?status=nonsense');
  assert.match(page.text('[data-notice-about="status"]'), /“nonsense”/);
});

test('a form without a script sends every ticked layer, and that is no filter', async () => {
  const query = layers.map(({ id }) => `layers=${id}`).join('&');
  const page = await site.open(`/map?q=&state=&${query}`);
  assert.deepEqual(propsOf(page).start['layers'], []);
});

test('the map opens at the place in the address, and not at one that is no place', async () => {
  const page = await site.open('/map?at=6.4,4.8,300');
  assert.notDeepEqual(propsOf(page).still, propsOf(start).still);
  assert.equal(propsOf(page).start['at'], '6.4,4.8,300');
  const wrong = await site.open('/map?at=somewhere');
  assert.equal(wrong.all('[data-notice-about="at"]').length, 1);
});

test('when nothing fits, the page says so and offers the way back', async () => {
  const page = await site.open('/map?q=zzzz');
  assert.match(page.text('.map-side'), /No facility fits the filters/);
  assert.ok(page.all('.map-side a').some((link) => page.text(link) === 'Clear the filters'));
});

test('the list as a table has the operator and the status of every facility', async () => {
  const page = await site.open('/map?view=list');
  const rows = page.all('tbody tr');
  assert.equal(rows.length, assets.length);
  for (const asset of assets) {
    const row = rows.find((item) => page.all(`a[href="/assets/${asset.id}"]`, item).length);
    assert.ok(row, asset.id);
    const text = page.text(row);
    assert.ok(text.includes(asset.geography), asset.id);
    if (asset.operator) assert.ok(text.includes(asset.operator), asset.id);
    if (asset.statusAsOf) assert.ok(text.includes(formatDate(asset.statusAsOf)), asset.id);
  }
});

test('the table filters like the map and leads back to it with the same filters', async () => {
  const [first, second] = layers;
  const page = await site.open(`/map?view=list&layers=${first?.id},${second?.id}`);
  assert.equal(
    page.all('tbody tr').length,
    assets.filter(({ layer }) => layer === first?.id || layer === second?.id).length,
  );
  // One field holds one kind, so two of them are a choice of their own there.
  const option = page.one('select[name="layers"] option[selected]');
  assert.equal(option.attribs['value'], `${first?.id},${second?.id}`);
  page.one(`#map-facilities a[href="/map?layers=${first?.id},${second?.id}"]`);
  assert.equal(page.one('main form input[name="view"]').attribs['value'], 'list');
});
