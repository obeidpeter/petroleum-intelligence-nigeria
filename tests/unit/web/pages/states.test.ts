// The pages of the states as the worker writes them. What to expect is counted from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapTargets } from '../../../../src/shared/links.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import { withoutOperator } from '../../../../src/web/pages/states/state-data.ts';
import { openSite, type Page } from '../site.ts';

const site = await openSite();
const { states, assets, layers } = site.data;
const inState = (id: string) => assets.filter((asset) => asset.states.includes(id));
const isRunning = ({ status }: Entity.Asset) => status === 'operating';
const nameOf = ({ id, name }: Entity.State) => (id === 'fct' ? name : `${name} State`);
const openState = ({ id }: Entity.State) => site.open(`/states/${id}`);

/** The links of a part of the page to pages of one kind, as ids, in their order. */
const linked = (page: Page, place: string, kind: string) =>
  page
    .all(`${place} a[href^="/${kind}/"]`)
    .map((link) => (link.attribs['href'] ?? '').slice(kind.length + 2));

/** The first state of the records for which a test has something to look at. */
function firstState(fits: (own: Entity.Asset[], state: Entity.State) => boolean): Entity.State {
  const found = states.find((state) => fits(inState(state.id), state));
  assert.ok(found, 'no state fits');
  return found;
}
const withMost = [...states].sort((a, b) => inState(b.id).length - inState(a.id).length)[0];
assert.ok(withMost);
const isEmpty = (own: readonly Entity.Asset[]) => own.length === 0;

// ---------- The list ----------

test('the list has every state once, below its zone, with what is on record', async () => {
  const page = await site.open('/states');
  assert.deepEqual(linked(page, '#states', 'states').sort(), states.map(({ id }) => id).sort());
  for (const { id, name, capital, zone } of states) {
    const row = page.one(`#states tr:has(a[href="/states/${id}"])`);
    const text = page.text(row);
    assert.ok(text.includes(name) && text.includes(`Capital: ${capital}`), id);
    assert.ok(page.all(`#zone-${zone} a[href="/states/${id}"]`).length, `${id} in ${zone}`);
    const own = inState(id);
    if (isEmpty(own)) assert.match(text, /No facility on record/);
    else assert.match(text, own.length === 1 ? /One facility/ : new RegExp(`${own.length} fac`));
  }
});

test('the margin counts the facilities on land and at sea', async () => {
  const page = await site.open('/states');
  const atSea = assets.filter((asset) => !asset.states.length).length;
  const text = page.text('#list');
  assert.ok(text.includes(`The ${assets.length - atSea} facilities on land`));
  assert.ok(text.includes(`${atSea} more stand at sea`));
});

test('a state is found by its name, its capital and with a spelling mistake', async () => {
  const state = firstState((own, { name, capital }) => !own.length && name !== capital);
  for (const words of [state.name, state.capital, state.capital.toLowerCase()]) {
    const page = await site.open(`/states?q=${encodeURIComponent(words)}`);
    assert.ok(linked(page, '#states', 'states').includes(state.id), words);
  }
  const corrected = await site.open('/states?q=Baylsa');
  assert.deepEqual(linked(corrected, '#states', 'states'), ['bayelsa']);
  assert.match(corrected.text('#states'), /No state has “Baylsa”\. This is for “bayelsa”\./i);
});

test('a zone leaves only its own states, and nothing found leads on', async () => {
  const zone = withMost.zone;
  const own = states.filter((state) => state.zone === zone);
  const page = await site.open(`/states?zone=${zone}`);
  assert.deepEqual(linked(page, '#states', 'states').sort(), own.map(({ id }) => id).sort());
  assert.equal(
    page.text('.live-form [role="status"]').replace(/ states?$/, ''),
    `${own.length} of ${states.length}`,
  );
  const other = states.find((state) => state.zone !== zone);
  assert.ok(other);
  const elsewhere = await site.open(`/states?q=${encodeURIComponent(other.name)}&zone=${zone}`);
  assert.match(elsewhere.text('#states'), /in other zones/);
  const nowhere = await site.open('/states?q=zzzz');
  assert.match(nowhere.text('#states'), /No state matches “zzzz”/);
  assert.equal(nowhere.one('#states a').attribs['href'], '/search?q=zzzz');
});

// ---------- One state ----------

test('a page of a state has all its facilities below their kinds, with operator and status', async () => {
  for (const state of states) {
    const page = await openState(state);
    assert.equal(page.text('h1'), nameOf(state));
    const own = inState(state.id);
    if (isEmpty(own)) continue;
    const text = page.text('#facilities');
    for (const layer of layers) {
      const group = own.filter((asset) => asset.layer === layer.id);
      const shown = linked(page, `#kind-${layer.id}`, 'assets');
      // A long list is cut, and says how many there are.
      if (shown.length === group.length)
        assert.deepEqual(shown.sort(), group.map(({ id }) => id).sort(), state.id);
      else {
        assert.ok(shown.length > 5, `${state.id} ${layer.id}`);
        assert.match(page.text(`#kind-${layer.id}`), new RegExp(`All ${group.length} `));
      }
    }
    for (const { operator, name } of own.slice(0, 5)) {
      assert.ok(text.includes(name), name);
      if (operator) assert.ok(text.includes(operator), operator);
    }
  }
});

test('the first words count the facilities, and how many a source reports as operating', async () => {
  const own = inState(withMost.id);
  const lede = (await openState(withMost)).text('main .lede');
  assert.ok(lede.includes(`${own.length} facilities on record in ${withMost.name} State`), lede);
  assert.ok(lede.includes(`${own.filter(isRunning).length} of them are reported as operating`));

  const single = firstState((all) => all.length === 1);
  const [only] = inState(single.id);
  const page = await openState(single);
  assert.equal(page.one('main .lede a').attribs['href'], `/assets/${only?.id}`);
  assert.match(page.text('main .lede'), /^This site has one facility on record/);
});

test('no state says that a facility stands still when its status is not stated', async () => {
  const state = firstState((own) => own.length > 1 && !own.some(isRunning));
  assert.match((await openState(state)).text('main .lede'), /None of them is reported as op/);
  const row = (await site.open('/states')).one(`#states tr:has(a[href="/states/${state.id}"])`);
  assert.match((await site.open('/states')).text(row), /none reported as operating/);
});

test('a state without a record says what that does not mean', async () => {
  const page = await openState(firstState(isEmpty));
  assert.match(page.text('main .lede'), /no petroleum facility on record.*not mean that there/);
  assert.match(page.text('#nothing'), /says nothing about whether the facility exists/);
  assert.equal(page.all('#facilities').length, 0);
  assert.ok(page.all('#nothing a[href="/guide/pia-authority"]').length);
  // An empty map would say less than where the state lies, so there is only its outline.
  assert.equal(page.all('[data-island]').length, 0);
  assert.equal(page.all('.states-outline .map-view-link').length, 1);
});

test('the words about a facility do not repeat its operator, which has a place of its own', () => {
  assert.equal(
    withoutOperator('An oil terminal on the coast, operated by Shell.', 'Shell'),
    'An oil terminal on the coast.',
  );
  assert.equal(
    withoutOperator('An oil terminal run by another company.', 'Shell'),
    'An oil terminal run by another company.',
  );
  assert.equal(withoutOperator('An oil terminal.', undefined), 'An oil terminal.');
});

test('the counts by status lead to the facilities that have it', async () => {
  const page = await openState(withMost);
  const links = page.all('main a[href*="status="]').map(({ attribs }) => attribs['href'] ?? '');
  assert.ok(links.length > 1);
  const countWith = (status: string | null) =>
    inState(withMost.id).filter((asset) => asset.status === status).length;
  for (const link of links) {
    const status = new URL(link, 'https://site.example').searchParams.get('status');
    const rows = (await site.open(link)).all('main table tbody tr');
    assert.equal(rows.length, countWith(status), link);
  }
});

test('a facility in several states names the others', async () => {
  const shared = assets.find((asset) => asset.states.length > 1);
  assert.ok(shared);
  for (const id of shared.states) {
    const page = await site.open(`/states/${id}`);
    const row = page.text(page.one(`#facilities tr:has(a[href="/assets/${shared.id}"])`));
    for (const other of shared.states) {
      const state = states.find((item) => item.id === other);
      assert.ok(state);
      assert.equal(
        row.split('Also in ')[1]?.includes(nameOf(state)),
        other !== id,
        `${id} ${other}`,
      );
    }
  }
});

test('only a state on the coast speaks of the sea, and what lies there has no state', async () => {
  const named = assets.find(
    ({ offshore, geography }) => offshore && /\boff Bayelsa\b/.test(geography),
  );
  assert.ok(named, 'no facility off Bayelsa');
  const page = await site.open('/states/bayelsa');
  const atSea = linked(page, '#sea', 'assets');
  assert.ok(atSea.includes(named.id));
  for (const id of atSea) assert.ok(assets.find((asset) => asset.id === id)?.offshore, id);
  assert.equal((await site.open('/states/kano')).all('#sea').length, 0);
});

test('each thing that the site does not have for a state has a reason and a way to it', async () => {
  const page = await openState(withMost);
  const subjects = page.all('#gaps h3').map((item) => page.text(item));
  for (const subject of ['Output', 'Fuel and gas prices', 'State and local charges'])
    assert.ok(subjects.includes(subject), subject);
  const reason = site.data.topics.find(({ id }) => id === 'state-production')?.reason;
  assert.ok(reason && page.text('#gaps').includes(reason));
  for (const item of page.all('#gaps .missing-item'))
    assert.ok(page.all('a', item).length, page.text(item));
});

test('the business routes fit the kinds on record', async () => {
  const depot = firstState((own) => own.some(({ layer }) => layer === 'depot'));
  const fitting = site.data.routes.filter((route) => mapTargets(route).includes('depot'));
  const shown = linked(await openState(depot), '#business', 'business');
  assert.ok(fitting.some(({ id }) => shown.includes(id)));
  assert.deepEqual(linked(await openState(firstState(isEmpty)), '#business', 'business'), []);
});

test('no page of a state shows a capacity, because no table of them may be made', async () => {
  for (const state of states) {
    const text = (await openState(state)).text('main');
    for (const { capacity } of inState(state.id))
      if (capacity) assert.ok(!text.includes(capacity.basis), `${state.id}: ${capacity.basis}`);
  }
});
