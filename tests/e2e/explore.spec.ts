// What a reader does with the explorer in a browser. What the worker writes for an address is
// checked in tests/unit/web/pages/explore.test.ts.
import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';
import { readAll } from './site-data.ts';

interface Series {
  id: string;
  name: string;
  shortName: string;
  unit: string;
  observations: { period: string; value: number | null }[];
}

const all = readAll<Series>('series');
const known = ({ observations }: Series) =>
  observations.filter(({ value }) => value !== null).map(({ period }) => period);
const get = (id: string): Series => {
  const series = all.find((other) => other.id === id);
  if (!series) throw new Error(`There is no series ${id}`);
  return series;
};
const oil = get('combined');
const crude = get('crude');
/** The longest record, and one of another unit. */
const longest = [...all].sort((a, b) => known(b).length - known(a).length)[0] as Series;
const rigs = get('rigs-active');

const names = [
  ...['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September'],
  ...['October', 'November', 'December'],
];
/** "2026-11" as a page writes it: "November 2026". */
const nameOf = (period = '') => `${names[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`;
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 500;

const picker = (page: Page) => page.locator('.explore-picker summary');
const box = (page: Page, series: Series) =>
  page.locator(`.explore-picker input[value="${series.id}"]`);
const title = (page: Page) => page.locator('#figures-title');
const compared = (page: Page) => page.locator('.comparison');
const chosen = (page: Page) => page.getByRole('list', { name: 'Chosen measures' });

async function open(page: Page, query = '') {
  await page.goto(`/explore${query}`);
  await islandsAreReady(page);
}
/** On a phone the months, and the ways to show the figures, fold behind one line each. */
async function openMonths(page: Page) {
  if (isPhone(page)) await page.locator('[aria-controls="explore-months"]').click();
}
async function openWays(page: Page) {
  if (isPhone(page)) await page.locator('[aria-controls="explore-ways"]').click();
}

// ---------- The first screen ----------

test('the chart stands on the first screen', async ({ page }) => {
  const screens = isPhone(page)
    ? [{ width: 390, height: 844 }]
    : [
        { width: 1440, height: 900 },
        { width: 1024, height: 768 },
        { width: 768, height: 1024 },
      ];
  for (const { width, height } of screens) {
    await page.setViewportSize({ width, height });
    await open(page);
    const plot = await page.getByRole('slider').boundingBox();
    // More than half of the plot is in view, and the newest figures above it.
    expect((plot?.y ?? height) + (plot?.height ?? 0) / 2, `${width} px`).toBeLessThan(height);
    await expect(page.locator('.chart-month').first()).toBeInViewport();
  }
});

// ---------- Choosing ----------

test('a measure that is chosen comes with its figures, and the address shows it again', async ({
  page,
}) => {
  await open(page);
  await picker(page).click();
  await box(page, rigs).check();
  await expect(page.getByText('3 of 4 chosen.')).toBeVisible();
  await page.getByRole('button', { name: 'Show the figures' }).click();
  await expect(box(page, rigs)).toBeHidden();
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toBeInViewport();
  await expect(compared(page).getByRole('link', { name: rigs.shortName })).toBeVisible();
  await expect(page).toHaveURL(`/explore?s=${oil.id},${crude.id},${rigs.id}`);
  await expect(page).toHaveTitle(/active rigs/i);
  const heading = (await title(page).textContent()) ?? '';
  const table = await compared(page).textContent();
  await page.reload();
  await islandsAreReady(page);
  await expect(title(page)).toHaveText(heading);
  await expect(compared(page)).toHaveText(table ?? '');
  await expect(page.locator('.chart-picture')).toHaveCount(2);
});

test('four measures are the most, and taking one out makes room', async ({ page }) => {
  await open(page, `?s=${oil.id},${crude.id},${rigs.id}`);
  await picker(page).click();
  await box(page, longest).check();
  await expect(page.getByText(/^4 are chosen, and more do not fit/)).toBeVisible();
  await expect(page.locator('.explore-picker [name="s"]:enabled')).toHaveCount(4);
  await box(page, crude).uncheck();
  await expect(page.locator('.explore-picker [name="s"]:disabled')).toHaveCount(0);
  // Escape closes the list and gives the focus back.
  await page.keyboard.press('Escape');
  await expect(box(page, crude)).toBeHidden();
  await expect(picker(page)).toBeFocused();
});

test('a word finds a measure, and its meaning comes when it is asked for', async ({ page }) => {
  await open(page);
  await picker(page).click();
  const boxes = page.locator('.explore-picker input[type="checkbox"]');
  const every = await boxes.count();
  await page.getByLabel('Find a measure').fill('rig');
  await expect(page.getByText(`of ${every} measures`)).toBeVisible();
  await expect(box(page, rigs)).toBeVisible();
  await expect(box(page, oil)).toHaveCount(0);
  // Enter finds nothing more, and it does not send the form or close the list.
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/explore');
  await box(page, rigs).check();
  await expect(chosen(page).getByRole('listitem')).toHaveCount(3);
  const meaning = page.locator('.explore-groups .field-check', {
    has: page.locator(`[value="${rigs.id}"]`),
  });
  const lines = await meaning.locator('small').count();
  await page.getByRole('button', { name: 'Say what each one means' }).click();
  await expect(meaning.locator('small')).toHaveCount(lines + 1);
  await page.getByLabel('Find a measure').fill('zzz');
  await expect(page.getByText('No measure has these words.')).toBeVisible();
  await page.getByLabel('Find a measure').fill('');
  await expect(boxes).toHaveCount(every);
});

test('choosing with the keyboard never puts the box under the bar at the end', async ({ page }) => {
  await open(page);
  await picker(page).click();
  const bar = page.locator('.explore-panel-end');
  const last = page.locator('.explore-picker input[type="checkbox"]:not(:checked)');
  for (const time of [3, 4]) {
    // The box that is nearest above the bar is the one that a new row above the list would push.
    const edge = (await bar.boundingBox())?.y ?? 0;
    const tops = await last.evaluateAll((all) => all.map((one) => one.getBoundingClientRect()));
    const index = tops.reduce(
      (best, { bottom }, at) => (bottom < edge && bottom > (tops[best]?.bottom ?? 0) ? at : best),
      tops.findIndex(({ bottom }) => bottom < edge && bottom > 0),
    );
    const next = last.nth(index);
    const value = await next.getAttribute('value');
    await next.press('Space');
    await expect(page.getByText(new RegExp(`^${time} (of 4|are) chosen`))).toBeVisible();
    const focused = page.locator(`.explore-picker input[value="${value}"]`);
    await expect(focused).toBeFocused();
    const own = await focused.boundingBox();
    expect((own?.y ?? 0) + (own?.height ?? 0)).toBeLessThanOrEqual(
      (await bar.boundingBox())?.y ?? 0,
    );
  }
});

test('figures that do not arrive are named, and can be asked for again', async ({
  page,
  pageErrors,
}) => {
  const address = `**/data/v1/shown/${rigs.id}.json`;
  // Cut off at first, and then in a form that only another version of the page can read.
  let attempts = 0;
  await page.route(address, (route) =>
    ++attempts === 1 ? route.abort() : route.fulfill({ json: { measure: { id: rigs.id } } }),
  );
  await open(page, `?s=${oil.id}`);
  await picker(page).click();
  await box(page, rigs).check();
  await page.keyboard.press('Escape');
  await expect(page.getByText(`${rigs.shortName} did not load.`)).toBeVisible();
  // The figures that are here stay.
  await expect(compared(page).getByRole('link', { name: oil.shortName })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByText(`${rigs.shortName} did not load.`)).toBeVisible();
  await page.unroute(address);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(compared(page).getByRole('link', { name: rigs.shortName })).toBeVisible();
  await expect(page.getByText('did not load.')).toHaveCount(0);
  expect(pageErrors.splice(0).every((error) => error.includes('ERR_FAILED'))).toBe(true);
});

test('measures are taken out with the keyboard, down to none', async ({ page }) => {
  await open(page);
  for (const { shortName } of [crude, oil]) {
    await chosen(page)
      .getByRole('link', { name: `Remove ${shortName}`, exact: true })
      .focus();
    await page.keyboard.press('Enter');
    await expect(picker(page)).toBeFocused();
  }
  await expect(title(page)).toHaveText('No measure is chosen');
  await expect(page).toHaveURL('/explore?s=none');
  const [first] = await page.locator('.message-empty a').all();
  await first?.press('Enter');
  await expect(compared(page)).toBeVisible();
  // The link that was pressed is gone, so the heading of what it showed has the focus.
  await expect(title(page)).toBeFocused();
});

test('a link of the page can still be opened in another tab', async ({ page, context }) => {
  test.skip(isPhone(page), 'A phone has no key to hold');
  await open(page);
  const [tab] = await Promise.all([
    context.waitForEvent('page'),
    page.getByRole('link', { name: '12 months' }).click({ modifiers: ['ControlOrMeta'] }),
  ]);
  await expect(tab).toHaveURL(/\/explore\?from=/);
  await expect(page).toHaveURL('/explore');
});

// ---------- The months ----------

test('the newest months can be chosen in one step, and every month again', async ({ page }) => {
  await open(page, `?s=${oil.id}`);
  await openMonths(page);
  const months = known(oil);
  await expect(page.getByRole('link', { name: '24 months' })).toBeVisible();
  await page.getByRole('link', { name: '12 months' }).click();
  await expect(page.locator('#figures')).toContainText(nameOf(months.at(-12)).split(' ')[0] ?? '');
  await expect(page.getByLabel('From', { exact: true })).toHaveValue(months.at(-12) ?? '');
  await expect(page).toHaveURL(`/explore?s=${oil.id}&from=${months.at(-12)}`);
  await page.getByRole('link', { name: 'All', exact: true }).click();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('');
  await expect(page).toHaveURL(`/explore?s=${oil.id}`);
});

test('a first month after the last one is said, and one press swaps them', async ({ page }) => {
  await open(page, `?s=${oil.id}`);
  await openMonths(page);
  const months = known(oil);
  await page.getByLabel('To', { exact: true }).selectOption(months[2] ?? '');
  await page.getByLabel('From', { exact: true }).selectOption(months[8] ?? '');
  await expect(page.getByText(`is after the last, ${nameOf(months[2])}`)).toBeVisible();
  await page.getByRole('link', { name: 'Swap the two months' }).click();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue(months[2] ?? '');
  await expect(page.getByText('is after the last')).toHaveCount(0);
});

// ---------- The figures ----------

test('a press on the chart reads that month in the table, and the address keeps it', async ({
  page,
}) => {
  await open(page, `?s=${oil.id}`);
  const slider = page.getByRole('slider');
  await slider.focus();
  await page.keyboard.press('Home');
  const [first] = known(oil);
  await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${nameOf(first)}`));
  await page.keyboard.press('Enter');
  await expect(compared(page).locator('thead')).toContainText(nameOf(first));
  await openWays(page);
  await expect(page.getByLabel('Month to compare')).toHaveValue(first ?? '');
  await expect(page).toHaveURL(new RegExp(`month=${first}`));
});

test('what the month is compared with and the way to show the figures can be changed', async ({
  page,
}) => {
  await open(page, `?s=${oil.id}`);
  const last = known(oil).at(-1);
  const earlier = known(oil).at(-2);
  await openWays(page);
  await page.getByLabel('Compared with').selectOption('mom');
  await expect(compared(page).locator('caption')).toHaveText(
    `${nameOf(last)} against the month before, ${nameOf(earlier)}`,
  );
  await page.getByText('Index', { exact: true }).click();
  await expect(page.locator('#figures')).toContainText('the first month with a figure, is 100.');
  // Enter sends the form of a page without a script. Here it changes nothing.
  await page.getByRole('radio', { name: 'Index' }).press('Enter');
  await expect(page.getByRole('radio', { name: 'Index' })).toBeFocused();
  await page.getByText('Table', { exact: true }).click();
  await expect(page.locator('.chart-table tbody tr')).toHaveCount(known(oil).length);
  await expect(page).toHaveURL(`/explore?s=${oil.id}&mode=index&with=mom&view=table`);
  await page.getByText('Chart', { exact: true }).click();
  await page.getByRole('button', { name: 'Start the axis at zero' }).click();
  await expect(page).toHaveURL(/zero=1/);
});

test('a table of many months shows all of them when it is asked to', async ({ page }) => {
  await open(page, `?s=${longest.id}&view=table`);
  const rows = page.locator('.chart-table tbody tr');
  const count = known(longest).length;
  expect(await rows.count()).toBeLessThan(count);
  await page.getByRole('button', { name: `Show all ${count} months` }).click();
  await expect(rows).toHaveCount(count);
});

// ---------- Taking away ----------

test('the file, the link and the citation are for what is shown', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const from = known(oil).at(-6) ?? '';
  await open(page, `?s=${oil.id}&from=${from}`);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  const lines = (await readFile(await file.path(), 'utf8')).trim().split('\r\n').slice(1);
  expect(lines.map((line) => line.slice(1, 8))).toEqual(known(oil).slice(-6));
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole('button', { name: 'Copy the link' }).click();
  await expect(page.getByText('Link copied.')).toBeVisible();
  expect(new URL(await copied()).search).toBe(`?s=${oil.id}&from=${from}`);
  await page.getByText('Cite these figures').click();
  await page.getByRole('button', { name: 'Copy the citation' }).click();
  await expect.poll(copied).toContain(nameOf(from).split(' ')[0]);
  expect(await copied()).toMatch(/As shown by [^,]+, opened on \d+ \w+ \d{4}\. http/);
});

test('the full file of a measure that was added has its name', async ({ page }) => {
  await open(page, `?s=${oil.id}`);
  await picker(page).click();
  await box(page, rigs).check();
  await page.getByRole('button', { name: 'Show the figures' }).click();
  await page.getByText('Full files, with every month on record').click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.downloads').getByRole('link', { name: rigs.shortName }).first().click(),
  ]);
  expect(file.suggestedFilename()).toBe(`${rigs.id}.csv`);
});

test('text of twice the size does not push the page sideways on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, `?s=${oil.id},${rigs.id}`);
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await expect(page.locator('.comparison').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

// ---------- Without a script ----------

test('without a script the form chooses measures, months and the table', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/explore');
  await picker(page).click();
  await box(page, crude).uncheck();
  await box(page, rigs).check();
  await page.locator('.explore-panel-end').getByRole('button').click();
  await expect(chosen(page).getByRole('listitem')).toHaveCount(2);
  await expect(compared(page).getByRole('link', { name: rigs.shortName })).toBeVisible();
  await page.getByText('Table', { exact: true }).click();
  await page.locator('#explore-ways').getByRole('button', { name: 'Show the figures' }).click();
  await expect(page).toHaveURL(/view=table/);
  await expect(page.locator('.chart-table tbody tr').first()).toBeVisible();
  await expect(page.locator('.yearly tbody tr').first()).toBeVisible();
  await context.close();
});

// ---------- Every state ----------

test('every state fits a narrow screen and has no accessibility problems', async ({ page }) => {
  test.slow();
  const four = [longest, rigs, oil, get('petrol-supply')].map(({ id }) => id).join();
  const before = known(longest)[0] ?? '';
  const states = [
    `?s=${four}`,
    `?s=${four}&mode=index&view=table`,
    '?s=none',
    `?s=${rigs.id}&from=${before}&to=${before}`,
    `?s=nothing,${rigs.id}&from=x&mode=x`,
  ];
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const state of states)
    await test.step(state, async () => {
      const { width = 0, height = 0 } = page.viewportSize() ?? {};
      await open(page, state);
      await picker(page).click();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(' ')}`)).toEqual([]);
      await page.setViewportSize({ width: 320, height: 640 });
      await expectNoSidewaysScrolling(page);
      await picker(page).click();
      await expectNoSidewaysScrolling(page);
      await page.setViewportSize({ width, height });
    });
});
