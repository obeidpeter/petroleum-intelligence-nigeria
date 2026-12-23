// The charts, on a page of test builds that draws any measure: /charts?s=combined,crude&from=2025-01.
// The figures to expect come from data/.
import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { expect, islandsAreReady, test } from './fixtures.ts';
import { read } from './site-data.ts';

interface Month {
  period: string;
  value: number | null;
  status: string;
}
interface Series {
  name: string;
  observations: Month[];
}

const oil = read<Series>('series/combined.json');
const crude = read<Series>('series/crude.json');
const known = (series: Series) => series.observations.filter(({ value }) => value !== null);
const newest = known(oil).at(-1) as Month;

const names = [
  ...['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September'],
  ...['October', 'November', 'December'],
];
/** "2026-11" as a page writes it: "November 2026". */
const nameOf = (period: string) => `${names[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`;
/** Without its decimal places, because the site rounds them. */
const write = (value: number | null) =>
  new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    value ?? NaN,
  );
const at = (series: Series, steps: number) => {
  const index = series.observations.findIndex(({ period }) => period === newest.period) + steps;
  return series.observations[index] as Month;
};

async function openChart(page: Page, query = '') {
  await page.goto(`/charts${query}`);
  await islandsAreReady(page);
  const part = page.locator('#lines');
  await expect(part.locator('.chart-picture').first()).toBeVisible();
  return {
    part,
    slider: part.getByRole('slider'),
    readout: part.locator('.chart-readout'),
    picture: part.locator('.chart-picture').first(),
  };
}

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 500;
const boxOf = async (part: Locator) => {
  const box = await part.boundingBox();
  if (!box) throw new Error('Not on the page');
  return box;
};

test('the arrow keys go from month to month, and the readout and the slider say the figures', async ({
  page,
}) => {
  const { slider, readout } = await openChart(page);
  await expect(readout).toContainText(nameOf(newest.period));
  await expect(readout).toContainText(write(newest.value));
  await expect(readout).toContainText(write(at(crude, 0).value));

  await slider.focus();
  for (const [key, steps] of [
    ['ArrowLeft', -1],
    ['PageDown', -13],
    ['ArrowRight', -12],
    ['PageUp', 0],
  ] as const) {
    await page.keyboard.press(key);
    const month = at(oil, steps);
    await expect(readout).toContainText(nameOf(month.period));
    await expect(readout).toContainText(write(month.value));
    await expect(slider).toHaveAttribute(
      'aria-valuetext',
      new RegExp(
        `^${nameOf(month.period)}.*${write(month.value)}.*${write(at(crude, steps).value)}`,
      ),
    );
  }

  await page.keyboard.press('Home');
  await expect(readout).toContainText(nameOf(known(oil)[0]?.period ?? ''));
  await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuenow', '0');
  // The last month can still be without a figure, and the chart says so.
  await page.keyboard.press('End');
  const last = oil.observations.at(-1) as Month;
  await expect(readout).toContainText(nameOf(last.period));
  await expect(readout).toContainText(
    last.value === null ? 'not published yet' : write(last.value),
  );
});

test('a mouse shows the month below it, and a press keeps it', async ({ page }) => {
  test.skip(isPhone(page), 'A phone has no mouse');
  const { slider, readout, picture } = await openChart(page);
  const box = await boxOf(picture);
  const first = known(oil)[0] as Month;
  await page.mouse.move(box.x + 60, box.y + 100);
  await expect(readout).toContainText(nameOf(first.period));
  await expect(readout).toContainText(write(first.value));
  // Only the look changes. The month that is chosen stays the same.
  await expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${nameOf(newest.period)}`));
  await page.mouse.move(box.x + 60, box.y - 60);
  await expect(readout).toContainText(nameOf(newest.period));

  await page.mouse.click(box.x + 60, box.y + 100);
  await page.mouse.move(box.x + 60, box.y - 60);
  await expect(readout).toContainText(nameOf(first.period));
  await page.keyboard.press('ArrowRight');
  await expect(readout).toContainText(nameOf((known(oil)[1] as Month).period));
});

test('a finger that moves sideways reads the chart, and one that moves down scrolls the page', async ({
  page,
}) => {
  test.skip(!isPhone(page), 'Only a phone has a finger');
  const { readout, picture } = await openChart(page);
  await picture.scrollIntoViewIfNeeded();
  const box = await boxOf(picture);
  const browser = await page.context().newCDPSession(page);
  const touch = async (type: string, x?: number, y?: number) => {
    const touchPoints = x === undefined || y === undefined ? [] : [{ x, y }];
    await browser.send('Input.dispatchTouchEvent', { type, touchPoints } as never);
  };
  const y = box.y + 60;
  await touch('touchStart', box.x + 200, y);
  for (const x of [180, 150, 120, 90, 60]) await touch('touchMove', box.x + x, y);
  const first = known(oil)[0] as Month;
  await touch('touchMove', box.x + 48, y);
  await expect(readout).toContainText(nameOf(first.period));
  await touch('touchEnd');
  await expect(readout).toContainText(nameOf(first.period));
  await expect(readout).toContainText(write(first.value));

  const before = await page.evaluate(() => scrollY);
  await touch('touchStart', box.x + 200, y + 100);
  for (const step of [20, 50, 90, 130]) await touch('touchMove', box.x + 200, y + 100 - step);
  await touch('touchEnd');
  await expect.poll(() => page.evaluate(() => scrollY)).not.toBe(before);
  await expect(readout).toContainText(nameOf(first.period));

  await page
    .locator('.chart-picture')
    .first()
    .tap({ position: { x: 200, y: 60 } });
  await expect(readout).not.toContainText(nameOf(first.period));
});

test('the axis says where it starts, and can start at zero', async ({ page }) => {
  const { part, picture } = await openChart(page);
  const button = part.getByRole('button', { name: 'Start the axis at zero' });
  await expect(part).toContainText(/The axis starts at [\d,]+ kb\/d, not at zero\./);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(part).toContainText('The axis starts at zero.');
  await expect(picture.locator('text').filter({ hasText: /^0$/ })).toHaveCount(1);
  await button.click();
  await expect(part).toContainText('not at zero');
});

test('moving over the chart moves nothing below it', async ({ page }) => {
  const { part, slider, picture } = await openChart(
    page,
    '?s=combined,gas,rigs-active,price-crude',
  );
  await slider.focus();
  // The figures of these measures end in different months, so the texts get longer and shorter.
  await page.keyboard.press('End');
  const { y } = await boxOf(picture);
  const top = (await boxOf(part)).y;
  for (let step = 0; step < 30; step++) {
    await page.keyboard.press('ArrowLeft');
    expect((await boxOf(picture)).y - (await boxOf(part)).y).toBe(y - top);
  }
});

test('the picture follows the width of the page, and the size of its text stays', async ({
  page,
}) => {
  test.skip(isPhone(page), 'The width of a phone does not change');
  const { picture } = await openChart(page);
  const { name } = crude;
  for (const width of [1300, 800, 500, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect
      .poll(async () => {
        const { width: drawn } = await boxOf(picture);
        return Math.round(drawn) - Number(await picture.getAttribute('width'));
      })
      .toBe(0);
    expect((await boxOf(picture)).width).toBeLessThanOrEqual(width);
    expect(
      await picture
        .locator('text')
        .first()
        .evaluate((text) => getComputedStyle(text).fontSize),
    ).toBe('12px');
  }
  // On a narrow screen the readout says which line is which.
  await expect(page.locator('#lines .chart-readout')).toContainText(name);
});

test('the file has every month with its exact figure and status', async ({ page }) => {
  const { part } = await openChart(page);
  await part.getByText('Table, files and citation').click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    part.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^[a-z0-9-]+\.csv$/);
  await expect(part.getByRole('status').filter({ hasText: 'CSV saved' })).toBeVisible();
  const lines = (await readFile(await file.path(), 'utf8')).trim().split('\r\n').slice(1);
  expect(lines).toHaveLength(oil.observations.length);
  for (const [index, { period, value, status }] of oil.observations.entries()) {
    const words = status === 'not_yet_published' ? 'not published yet' : status;
    const second = crude.observations[index]?.value ?? '';
    expect(lines[index]).toContain(`"${period}","${value ?? ''}","${words}","${second}"`);
  }
});

test('the bars of the parts have the length of their share', async ({ page }) => {
  await page.goto('/charts');
  await islandsAreReady(page);
  const rows = page.locator('#parts tbody tr').filter({ has: page.locator('.chart-bar rect') });
  const found: { share: number; width: number }[] = [];
  for (const row of await rows.all()) {
    const { width } = await boxOf(row.locator('.chart-bar rect'));
    const share = /([\d.]+)%/.exec(await row.innerText())?.[1];
    if (share && Number(share) > 1) found.push({ share: Number(share), width });
  }
  expect(found.length).toBeGreaterThan(1);
  const longest = found.reduce((a, b) => (b.share > a.share ? b : a));
  for (const { share, width } of found)
    expect(Math.abs(width / longest.width - share / longest.share)).toBeLessThan(0.02);
});

test('the image is a picture of the chart in the colours of the page', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const { part } = await openChart(page);
  await part.getByText('Table, files and citation').click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    part.getByRole('button', { name: 'Save the image' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/\.png$/);
  await expect(part.getByRole('status').filter({ hasText: 'Image saved' })).toBeVisible();
  const image = await readFile(await file.path());
  const found = await page.evaluate(async (text) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${text}`;
    await picture.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [picture.width, picture.height];
    const paper = canvas.getContext('2d');
    if (!paper) throw new Error('No canvas');
    paper.drawImage(picture, 0, 0);
    const { data } = paper.getImageData(0, 0, picture.width, picture.height);
    const colours = new Map<string, number>();
    for (let place = 0; place < data.length; place += 4) {
      const colour = data.slice(place, place + 3).join();
      colours.set(colour, (colours.get(colour) ?? 0) + 1);
    }
    const token = (name: string) => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.color = `var(${name})`;
      const colour = getComputedStyle(probe).color.replace(/[^\d,]/g, '');
      probe.remove();
      return colours.get(colour) ?? 0;
    };
    return {
      width: picture.width,
      height: picture.height,
      paper: token('--paper'),
      lines: [token('--line-1'), token('--line-2')],
    };
  }, image.toString('base64'));
  expect(found.width).toBe(2000);
  expect(found.paper).toBeGreaterThan(found.width * found.height * 0.8);
  for (const dots of found.lines) expect(dots).toBeGreaterThan(1000);
});

test('on paper the lines have its width, and the closed table is left out', async ({ page }) => {
  const { part, picture } = await openChart(page);
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 688, height: 1000 });
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(picture).toHaveAttribute('width', '688');
  await expect(part.getByRole('table')).toBeHidden();
  await expect(part.locator('.citation-text')).toBeVisible();
  await expect(part.getByRole('button')).toHaveCount(0);
});

test('without a script the newest figures and the table are there', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/charts');
  const part = page.locator('#lines');
  await expect(part.locator('.chart-readout')).toContainText(write(newest.value));
  await expect(part.locator('.chart-plot')).toBeHidden();
  await expect(part.getByRole('button')).toHaveCount(0);
  await expect(part.getByRole('slider')).toHaveCount(0);
  await part.getByText('Table, files and citation').click();
  await expect(part.getByRole('table')).toContainText(write(newest.value));
  // Paper has no lines then, so it has the table.
  await part.getByText('Table, files and citation').click();
  await page.emulateMedia({ media: 'print' });
  await expect(part.getByRole('table')).toBeVisible();
  await context.close();
});
