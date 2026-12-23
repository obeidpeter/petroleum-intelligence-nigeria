import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { latest, metric, monthName, sourceUrl, twoDecimals } from './site-data.ts';

/** Presses a button and returns the file it saves. */
async function save(page: Page, button: string) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ]);
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
}

/** Reads CSV that starts with a byte order mark and in which every cell is quoted. */
const parseCsv = (text: string) =>
  text
    .replace(/^\uFEFF/, '')
    .split('\r\n')
    .filter(Boolean)
    .map((line) => line.slice(1, -1).split('","'));

const published = (id: string) => metric(id).observations.filter((row) => row.value !== null);

test('the CSV file holds every month of the chosen series', async ({ page }) => {
  await page.goto('/');
  for (const id of ['combined', 'domestic']) {
    const { name, unit, observations: rows } = metric(id);
    await page.getByLabel('Measure').selectOption(id);
    const file = await save(page, 'Export chart CSV');
    expect(file.name).toBe(`petroleum-${id}.csv`);
    // Without the mark, Excel shows signs such as the naira sign wrongly.
    expect(file.text.charAt(0)).toBe('\uFEFF');
    const [columns = [], ...lines] = parseCsv(file.text);
    const records = lines.map((cells) =>
      Object.fromEntries(columns.map((column, index) => [column, cells[index]])),
    );
    const compared = published(id)
      .slice(-2)
      .map((row) => row.period);
    expect(records).toHaveLength(rows.length);
    for (const [index, row] of rows.entries())
      expect(records[index]).toMatchObject({
        metric: name,
        period: row.period,
        value: String(row.value ?? ''),
        unit,
        status: row.status,
        selected_for_comparison: String(compared.includes(row.period)),
      });
    expect(records.find((row) => row['period'] === latest(id).period)?.['source_url']).toBe(
      sourceUrl(id),
    );
  }
});

test('the briefing file matches the briefing on the page', async ({ page }) => {
  const first = published('crude')[0];
  expect(first).toBeDefined();
  await page.goto('/');
  await page.getByLabel('Measure').selectOption('crude');
  await page.getByLabel('Compare from').selectOption(first?.period ?? '');
  await page.getByRole('button', { name: 'Generate briefing' }).click();

  const { name, unit } = metric('crude');
  const end = latest('crude');
  const file = await save(page, 'Download briefing');
  expect(file.name).toBe('petroleum-briefing.txt');
  const months = `${monthName(first?.period ?? '', 'short')} to ${monthName(end.period, 'short')}`;
  expect(file.text.startsWith(`${name}\n${months} · `)).toBe(true);
  expect(file.text).toContain(
    `Reported values: ${twoDecimals(first?.value ?? 0)} and ${twoDecimals(end.value)} ${unit}.\n`,
  );
  expect(file.text).toContain(`\n${sourceUrl('crude')}\n`);
  await expect(page.getByRole('status').filter({ hasText: months })).toHaveText(
    file.text.split('\n')[1] ?? '',
  );
});

test('the assistant’s briefing can be saved', async ({ page }) => {
  const { period, value } = latest('crude');
  await page.goto('/#assistant');
  await page
    .getByLabel('Your question')
    .fill(`Draft a briefing on crude oil in ${monthName(period, 'long')}`);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  const file = await save(page, 'Download briefing');
  expect(file.name).toBe('petroleum-evidence-briefing.txt');
  expect(file.text).toMatch(/^Briefing · Crude oil only\n\n/);
  expect(file.text).toContain(`${twoDecimals(value)} ${metric('crude').unit}`);
  expect(file.text).toContain(`\n${sourceUrl('crude')}`);
});

test('the sources page links the data files under their own names', async ({ page }) => {
  await page.goto('/#sources');
  for (const [link, path, name] of [
    ['Download public dataset and metadata', '/data/public.json', 'petroleum-public-data.json'],
    ['Download boundary GeoJSON', '/data/nigeria-adm1.geojson', 'nigeria-adm1-pilot.geojson'],
  ] as const) {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: link }).click(),
    ]);
    expect(file.suggestedFilename()).toBe(name);
    const served = await page.request.get(path);
    expect(await readFile(await file.path(), 'utf8')).toBe(await served.text());
  }
});
