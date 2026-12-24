// The pages about businesses as the worker writes them, for every way to answer the choices of every
// route. business-plan.test.ts has the calculation behind them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nextDates } from '../../../../src/shared/calendar.ts';
import { startOptions, type Picked } from '../../../../src/shared/costs.ts';
import { formatMoneyRange } from '../../../../src/shared/format.ts';
import { gasLayers, linkAddress, mapTargets } from '../../../../src/shared/links.ts';
import { planOf, type Plan, type Route } from '../../../../src/web/pages/business/plan.ts';
import { tasksOf } from '../../../../src/web/pages/business/tasks.ts';
import { openSite, origin, type Element, type Page } from '../site.ts';
import { everyPick } from './picks.ts';

const site = await openSite();
const { routes, fees, calendar } = site.data;

/** Text without spaces: the page parts long texts of a record into paragraphs. */
const letters = (text: string) => text.replace(/\s+/g, '');

/**
 * What a reader sees without opening anything. Only the longer lists of terms may be closed, and on
 * a phone the help of a choice.
 */
function visibleText(page: Page, selector = 'main'): string {
  assert.equal(page.all('main details:not(#terms details, .business-choice details)').length, 0);
  return letters(page.text(selector));
}

// ---------- All businesses ----------

test('the table has every business with its licences, who grants them and a reason to stop', async () => {
  const page = await site.open('/business');
  assert.equal(page.all('#all tbody tr').length, routes.length);
  for (const { id, name, permits, stopIf = [] } of routes) {
    const row = page.one(`#all tr:has(th a[href="/business/${id}"])`);
    assert.equal(page.text(page.one('th', row)), name);
    const main = permits.filter((permit) => permit.main);
    assert.deepEqual(
      page.all('li', row).map((item) => page.text(item)),
      main.map(({ title }) => title),
    );
    for (const { authority } of main)
      for (const name of authority.split(' and ')) assert.ok(page.text(row).includes(name));
    assert.ok(stopIf[0] && page.text(row).includes(stopIf[0]), `${id} has no reason to stop`);
  }
});

test('every business answers a wish of the reader, and every wish leads to its page', async () => {
  const page = await site.open('/business');
  const links = page.all('#tasks .link-list a').map(({ attribs }) => attribs['href'] ?? '');
  for (const { id } of routes)
    assert.ok(
      links.some((link) => link.split('?')[0] === `/business/${id}`),
      `nothing leads to ${id}`,
    );
  for (const link of links) (await site.open(link)).none('[data-notices] > *', link);
});

test('a business that nobody has given a wish still gets a link', async () => {
  const [first] = routes;
  assert.ok(first);
  const groups = tasksOf({
    ...site.data,
    routes: [{ ...first, id: 'new-business', name: 'A new business' }],
    find: () => undefined,
  } as unknown as Parameters<typeof tasksOf>[0]);
  assert.deepEqual(
    groups.flatMap(({ tasks }) => tasks),
    [{ label: 'A new business', route: 'new-business' }],
  );
});

// ---------- One business ----------

const addressOf = ({ id, choices = [] }: Route, picked: Picked) => {
  const query = choices.map((choice) => `${choice.id}=${picked[choice.id]?.join(',') || 'none'}`);
  return `/business/${id}${query.length ? `?${query.join('&')}` : ''}`;
};

/** Opens the page of every route for every way to answer its choices. */
async function onEveryPlan(
  check: (page: Page, plan: Plan, route: Route, address: string, picked: Picked) => void,
) {
  for (const route of routes)
    for (const picked of everyPick(route)) {
      const address = addressOf(route, picked);
      check(await site.open(address), planOf(route, fees, picked), route, address, picked);
    }
}

const texts = (page: Page, selector: string, within?: Element) =>
  page.all(selector, within).map((element) => page.text(element));

test('the steps, the sums and the texts follow every choice together', async () => {
  await onEveryPlan((page, plan, _, address) => {
    assert.deepEqual(
      texts(page, '.steps h3'),
      plan.steps.map(({ permit }) => permit.title),
      address,
    );
    for (const { permit, lines } of plan.steps) {
      const step = page.one(`.steps > [id="${permit.id}"]`);
      assert.ok(letters(page.text(step)).includes(letters(permit.text)), permit.id);
      if (permit.validity) assert.ok(page.text(step).includes(permit.validity), permit.id);
      const amounts = texts(page, '.steps-fee .amount, .steps-elsewhere', step);
      assert.equal(amounts.length, Math.max(1, lines.length), `${address} ${permit.id}`);
      lines.forEach(({ amount }, index) => {
        if (amount) assert.equal(amounts[index], formatMoneyRange(amount));
      });
      if (lines.length) continue;
      const other = permit.link?.startsWith('business/') && linkAddress(permit.link);
      const link = page.all('.steps-elsewhere a', step)[0]?.attribs['href'];
      assert.equal(link ?? false, other ?? false, `${address} ${permit.id}`);
      const isTraining = /centre sets the course fee/.test(permit.text);
      if (!other)
        assert.deepEqual(amounts, [isTraining ? 'Set by the training centre' : 'No fee found']);
    }

    const [law] = page.all('#first-year .cost-table');
    assert.ok(law);
    const rows = page.all('tr:has(> td)', law);
    const totals = plan.lawTotals.map(formatMoneyRange);
    const unconfirmed = plan.unconfirmed.map(() => null);
    const lines = [...plan.law, undefined, ...unconfirmed, ...plan.optional];
    assert.equal(rows.length, lines.length, address);
    rows.forEach((row, index) => {
      const line = lines[index];
      if (line === null) return;
      const amount = page.text(page.one('td.num', row));
      if (!line) {
        assert.deepEqual(amount, totals.join('and '), address);
        return;
      }
      assert.equal(page.text(page.one('.cost-table-label', row)), line.label, address);
      if (line.note) assert.ok(page.text(row).includes(line.note), `${address} ${line.id}`);
      const { fee } = line;
      const links = page
        .all('a[href^="/business/fees"]', row)
        .map(({ attribs }) => attribs['href']);
      assert.deepEqual(links, fee ? [`/business/fees#${fee.table}-${fee.row}`] : [], address);
      assert.ok(amount.startsWith(line.amount ? formatMoneyRange(line.amount) : 'It depends'));
    });

    const sentence = page.text('.business-answer .lede');
    for (const total of totals) assert.ok(sentence.includes(total), address);
    assert.deepEqual(texts(page, '.business-total'), totals, address);
    // What a screen reader hears after a choice.
    for (const count of texts(page, '.live-form [role="status"]'))
      for (const total of totals) assert.ok(count.includes(total), address);
  });
});

test('the sum always says what is missing from it', async () => {
  await onEveryPlan((page, { main, quotes, optional, estimates }, _, address) => {
    if (!main.length) return;
    const sentence = page.text('.business-answer .lede');
    assert.match(sentence, /That is not the full cost: /, address);
    assert.equal(/quoted/.test(sentence), quotes.length > 0, address);
    assert.equal(/only in some cases/.test(sentence), optional.length > 0, address);
    assert.equal(/equipment, premises and staff/.test(sentence), estimates.length > 0, address);
    const [sum] = page.all('#first-year .cost-table-sum');
    assert.match(page.text(sum!), /Without /);
  });
});

test('every cost to be quoted has a field, says whom to ask, and is missing from the total', async () => {
  await onEveryPlan((page, { quotes }, _, address) => {
    const fields = page.all('[data-island="business/quotes"] input');
    assert.deepEqual(
      fields.map(({ attribs }) => attribs['name']),
      quotes.map(({ id }) => id),
      address,
    );
    if (!quotes.length) return;
    const table = page.one('[data-island="business/quotes"] table');
    quotes.forEach(({ label, note }) => {
      const [row] = page
        .all('tbody tr', table)
        .filter((item) => texts(page, '.cost-table-label', item)[0] === label);
      assert.ok(row && note && page.text(row).includes(note), `${address} ${label}`);
      // Without a script there is nothing to type into.
      assert.equal(texts(page, '[data-without-script]', row)[0], 'To be quoted');
    });
    assert.match(
      page.text(table),
      new RegExp(
        `Not a full cost: ${quotes.length} of ${quotes.length} quotes? (is|are) missing\\.`,
      ),
    );
  });
});

test('of every fee the page says whether it comes back every year', async () => {
  await onEveryPlan((page, { later, steps }, _, address) => {
    const shown = visibleText(page, '#later-years');
    const again = later.again.map(({ line }) => line);
    for (const { label } of [...later.yearly, ...again, ...later.optional])
      assert.ok(shown.includes(letters(label)), `${address} ${label}`);
    // The words of the documents stand once, however many fees they are about.
    const said = texts(page, '#later-years .business-again li');
    for (const { line, text, optional } of later.again) {
      const name = optional ? `${line.label} (only if it applies)` : line.label;
      assert.equal(
        said.filter((item) => item.includes(name) && item.endsWith(text)).length,
        1,
        `${address} ${line.id}`,
      );
    }
    assert.equal(said.length, new Set(later.again.map(({ text }) => text)).size, address);
    // The rest is a question, unless the permit itself says how long it holds.
    const asked = later.open.filter(({ id, label }) => {
      const step = steps.find(({ lines }) => lines.some((line) => line.id === id));
      const { validity } = step?.permit ?? {};
      assert.ok(shown.includes(letters(validity ?? label)), `${address} ${label}`);
      return !validity;
    });
    const asks = page.all('#later-years .business-open li').length;
    assert.equal(asks, asked.length, address);
    if (asks) assert.match(shown, /Askwhetherthesecomebackeveryyear/);
    const [sum] = page.all('#later-years .cost-table-sum');
    assert.equal(sum !== undefined, later.yearly.length > 0, address);
    if (sum)
      assert.equal(
        page.text(page.one('td.num', sum)),
        later.totals.map(formatMoneyRange).join('and '),
      );
  });
});

test('what is open and what to ask never stands behind a click', async () => {
  await onEveryPlan((page, { steps, law, optional, quotes }, route, address) => {
    const shown = visibleText(page);
    for (const text of [
      route.costNote,
      ...(route.stopIf ?? []),
      ...route.steps.map((step) => step.text),
      ...(route.choices ?? []).flatMap(({ help }) => help ?? []),
      ...steps.map(({ permit }) => permit.text),
      ...[...law, ...optional, ...quotes].flatMap(({ note }) => note ?? []),
    ])
      assert.ok(shown.includes(letters(text)), `${address}: ${text}`);
  });
});

test('the controls show what the page is for', async () => {
  await onEveryPlan((page, _, { choices = [] }, address, picked) => {
    for (const { id } of choices) {
      const set = page
        .all(`.live-form [name="${id}"][checked], .live-form [name="${id}"] option[selected]`)
        .map(({ attribs }) => attribs['value']);
      assert.deepEqual(set, picked[id], address);
    }
    page.none('[data-notices] > *', address);
  });
});

test('what a choice does not put in place is the same for every choice', async () => {
  const rest = new Map<string, string>();
  await onEveryPlan((page, _, { id }, address) => {
    const text = ['#plan', '.live-form'].reduce(
      (left, part) =>
        page.all(part).reduce((whole, one) => whole.replace(page.text(one), ''), left),
      page.text('main').replace(origin + address, ''),
    );
    assert.equal(text, rest.get(id) ?? text, address);
    rest.set(id, text);
  });
});

test('a form that sends every field leads to the same page', async () => {
  for (const { id, choices = [] } of routes)
    for (const choice of choices.filter(({ pick, start }) => pick === 'any' && start.length)) {
      const base = `/business/${id}?${choice.id}=none`;
      const nothing = await site.open(base);
      assert.equal(nothing.all(`.live-form [name="${choice.id}"][checked]`).length, 0);
      // Without a script, the hidden field is sent beside the boxes that are ticked.
      const both = await site.open(`${base}&${choice.id}=${choice.options[0]?.id}`);
      assert.equal(both.all(`.live-form [name="${choice.id}"][checked]`).length, 1);
      both.none('[data-notices] > *');
    }
});

test('an answer that a route does not have is named, and the page shows the start', async () => {
  for (const route of routes)
    for (const choice of route.choices ?? []) {
      const page = await site.open(`/business/${route.id}?${choice.id}=nonsense`);
      assert.match(page.text(`[data-notice-about="${choice.id}"]`), /“nonsense”/);
      const { steps } = planOf(route, fees, startOptions(route));
      assert.equal(page.all('.steps > li').length, steps.length);
    }
});

test('allowances of this site are never mixed with fees', async () => {
  const older = routes.filter(({ startup }) => startup);
  assert.ok(older.length);
  for (const route of older) {
    const page = await site.open(`/business/${route.id}`);
    const { estimates } = planOf(route, fees);
    const section = page.one('#allowances');
    assert.match(page.text(section), /No law sets these\./);
    // The note says which fees are in an allowance already, so it stands beside them.
    assert.ok(letters(page.text(section)).includes(letters(route.costNote)));
    for (const { label, amount } of estimates) {
      assert.ok(page.text(section).includes(label) && amount);
      assert.ok(!page.text('#first-year table').includes(label));
    }
    const sum = page.text(page.one('.cost-table-sum td.num', section));
    assert.equal(sum, formatMoneyRange({ currency: 'NGN', ...route.startup! }));
  }
  for (const { id } of routes.filter(({ startup }) => !startup))
    assert.equal((await site.open(`/business/${id}`)).all('#allowances').length, 0);
});

test('the dates of what is picked stand in their order, each once', async () => {
  const event = (id: string) => calendar.find((item) => item.id === id)!;
  await onEveryPlan((page, { steps }, { dates = [] }, address) => {
    const shown = page.all('#dates .dated-list > li').map(({ attribs }) => attribs['id'] ?? '');
    const wanted = new Set([...steps.flatMap(({ permit }) => permit.dates ?? []), ...dates]);
    assert.deepEqual([...shown].sort(), [...wanted].sort(), address);

    // What runs out stands first, and the licence or permit of the business before all others.
    const renewals = shown.filter((id) => event(id).task === 'renew');
    assert.deepEqual(shown.slice(0, renewals.length), renewals, address);
    const main = steps.find(({ permit }) => permit.main && permit.dates)?.permit.dates ?? [];
    if (main.length) assert.ok(main.includes(shown[0] ?? ''), address);

    // One that only a rule sets has no place among the days.
    const others = shown.slice(renewals.length).map((id) => nextDates(event(id), site.today, 1)[0]);
    const days = others.map((next) => next?.date ?? '9');
    assert.deepEqual(days, [...days].sort(), address);
  });
});

test('a permit and a licence do not show each other’s dates', async () => {
  const permit = 'nmdpra-service-permit-renewal';
  const upstream = 'nuprc-service-permit-renewal';
  const licence = 'nmdpra-licence-renewal';
  const renewals = async (address: string) =>
    (await site.open(address))
      .all('#dates .dated-list > li')
      .map(({ attribs }) => attribs['id'] ?? '')
      .filter((id) => [permit, upstream, licence].includes(id));
  for (const [address, ids] of [
    ['/business/cng-refuelling?business=workshop', [permit]],
    ['/business/cng-refuelling?business=retail-station', [licence]],
    ['/business/cng-refuelling?business=workshop,mother-station', [licence, permit]],
    ['/business/petroleum-haulage', [permit, licence]],
    ['/business/upstream-service-company', [upstream]],
    ['/business/upstream-service-company?upstream-permit=none&downstream-permit=major', [permit]],
    ['/business/filling-station', [licence]],
  ] as const)
    assert.deepEqual(await renewals(address), ids, address);
});

test('the licences at the top lead to their steps', async () => {
  await onEveryPlan((page, { main }, _, address) => {
    const links = page.all('.business-facts li a').map(({ attribs }) => attribs['href']);
    assert.deepEqual(
      links,
      main.map(({ id }) => `#${id}`),
      address,
    );
  });
});

test('the page says at its top that it is no advice, who decides and when it was reviewed', async () => {
  for (const { id, permits } of routes) {
    const page = await site.open(`/business/${id}`);
    const about = page.text('.business-answer .side');
    assert.match(about, /General information, not legal advice\. .+ which licence fits a plan\./);
    assert.match(about, /Reviewed \d/);
    assert.ok(permits.some(({ main, authority }) => main && about.includes(authority)));
  }
});

// ---------- The remediation fund ----------

test('a payment that the law asks for and nobody has confirmed stands beside every sum', async () => {
  let count = 0;
  await onEveryPlan((page, plan, { unconfirmed = [] }, address, picked) => {
    const wanted = unconfirmed.filter(
      ({ when }) => !when || when.some(({ choice, option }) => picked[choice]?.includes(option)),
    );
    const shown = texts(page, '.business-left-out');
    assert.equal(shown.length, wanted.length, address);
    wanted.forEach(({ name, authority, yearly, note }, index) => {
      count += 1;
      const amount = formatMoneyRange(yearly);
      assert.match(shown[index] ?? '', /^Not in the sum: .+ this site has not confirmed whether /);
      assert.ok(shown[index]?.includes(`whether ${authority} charges it`), address);
      // One rate for each licence: with two licences the reader has to know that it comes twice.
      assert.ok(shown[index]?.includes(`${amount} a year for each licence`), address);
      for (const part of ['.business-left-out', '#first-year', '#later-years']) {
        assert.ok(page.text(part).includes(amount), `${address} ${part}`);
        assert.ok(page.text(part).toLowerCase().includes(name), `${address} ${part}`);
      }
      assert.ok(page.text('#first-year').includes(note), address);
    });
    // The estimate stands far below the payment, so it says once more that it leaves it out.
    const [estimate] = page.all('#allowances .cost-table-sum');
    if (estimate)
      assert.equal(/ above is not in it\./.test(page.text(estimate)), wanted.length > 0, address);
    // The sums themselves stay without it.
    assert.deepEqual(texts(page, '.business-total'), plan.lawTotals.map(formatMoneyRange));
  });
  assert.ok(count > 5);
});

test('the payment into the remediation fund is the same for every business that has it', () => {
  const [first, ...others] = routes.flatMap(({ unconfirmed = [] }) =>
    unconfirmed.filter(({ id }) => id === 'remediation-fund'),
  );
  assert.ok(first && others.length > 1);
  for (const other of others)
    assert.deepEqual({ ...other, when: undefined }, { ...first, when: undefined });
  // A workshop has a permit and no licence, so the Act does not tie the payment to it.
  const workshops = routes.filter(({ permits }) =>
    permits.every(({ title }) => !/licen/i.test(title)),
  );
  for (const { id, unconfirmed } of workshops) assert.equal(unconfirmed, undefined, id);
});

test('the places on the map are the ones that the business names', async () => {
  const { assets, layers } = site.data;
  for (const route of routes) {
    const page = await site.open(`/business/${route.id}`);
    const targets = mapTargets(route);
    for (const target of targets) {
      const place = assets.find(({ id }) => id === target);
      const name = place?.name ?? layers.find(({ id }) => id === target)?.label;
      if (name) assert.ok(page.text('#places').includes(name), `${route.id} ${target}`);
    }
    const kinds = targets.flatMap((target) => (target === 'gas' ? gasLayers : target));
    const fits = assets.filter(({ id, layer }) => kinds.includes(id) || kinds.includes(layer));
    // A place or two are only in the list.
    assert.equal(page.all('#places .map-view').length, fits.length > 2 ? 1 : 0, route.id);
  }
});

test('a business around cooking gas shows every place on record that handles it', () => {
  const handles = site.data.assets.filter(({ description }) => /\bLPG\b/.test(description));
  assert.ok(handles.length > 3);
  for (const id of ['lpg-distribution', 'lpg-refilling-plant', 'gas-logistics-software']) {
    const targets = mapTargets(routes.find((route) => route.id === id)!);
    // By its own name, or with all the others of its kind.
    const shown = targets.flatMap((target) => (target === 'gas' ? gasLayers : target));
    const missing = handles.filter(
      (place) => ![place.id, place.layer].some((is) => shown.includes(is)),
    );
    assert.deepEqual(
      missing.map((place) => place.id),
      [],
      id,
    );
  }
});
