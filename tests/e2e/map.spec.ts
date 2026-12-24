// The map as the page /map uses it, on a page that only test builds have, and the small maps in the
// gallery. What to expect comes from data/. Places on the screen are worked out here from the
// longitude and the latitude, not with the code of the map.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { read, readAll } from './site-data.ts';

interface Asset {
  id: string;
  name: string;
  layer: string;
  states: string[];
  point: [number, number];
  precision: string;
}
const assets = readAll<Asset>('assets');
const states = read<{ id: string; name: string }[]>('states.json');
const recordsFile = '**/data/v1/map/records.json';
const groundFile = '**/data/v1/map/ground.json';

const mapOf = (page: Page) => page.getByRole('application');
const marksOf = (page: Page) => mapOf(page).getByRole('button');
const toolsOf = (page: Page) => page.locator('.map-view-tools');
const isPhone = () => test.info().project.name === 'phone';

async function openMap(page: Page, query = '') {
  await page.goto(`/map-trial${query}`);
  await expect(mapOf(page)).toBeVisible();
  await atRest(page);
}
/** Nothing moves any more, and names and marks are arranged for what is shown. */
const atRest = async (page: Page) => {
  await expect(mapOf(page)).not.toHaveAttribute('data-moving');
};

interface Shown {
  /** Pixels for a degree of latitude. */
  scale: number;
  /** Where a place is, in pixels from the upper left corner of the screen. */
  toScreen(point: [number, number]): { x: number; y: number };
  middle: { x: number; y: number };
}
async function readView(page: Page): Promise<Shown> {
  const box = await mapOf(page).boundingBox();
  const transform = await mapOf(page).locator('> g').first().getAttribute('transform');
  const [x = 0, y = 0, unit = 0] = (transform?.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
  if (!box) throw new Error('The map is not shown');
  const scale = unit * read<{ unitsPerDegree: number }>('geo/ground.json').unitsPerDegree;
  return {
    scale,
    toScreen: ([longitude, latitude]) => ({
      x: box.x + x + longitude * Math.cos((9.1 * Math.PI) / 180) * scale,
      y: box.y + y - latitude * scale,
    }),
    middle: { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  };
}
const press = (page: Page, { x, y }: { x: number; y: number }) =>
  isPhone() ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
const activate = (mark: Locator) => (isPhone() ? mark.tap() : mark.click());

/** A mark with such a text that can be pressed: some are drawn outside the view, for a drag. */
async function inView(page: Page, text: RegExp): Promise<Locator | undefined> {
  const [map, tools] = [await mapOf(page).boundingBox(), await toolsOf(page).boundingBox()];
  if (!map || !tools) throw new Error('The map is not shown');
  for (const mark of await marksOf(page).filter({ hasText: text }).all()) {
    const box = await mark.boundingBox();
    if (!box) continue;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const isInside = x > map.x && x < map.x + map.width && y > map.y && y < map.y + map.height;
    if (isInside && (x < tools.x || y < tools.y)) return mark;
  }
  return undefined;
}

/** How many facilities the label of a mark stands for. */
const countIn = (label: string) => Number(/^(\d+) facilit(?:y|ies) /.exec(label)?.[1] ?? 1);

/** Goes through all marks with Page Down and gives their labels. */
async function walk(page: Page): Promise<string[]> {
  const map = mapOf(page);
  const current = async () => {
    const id = await map.getAttribute('aria-activedescendant');
    return id ? ((await page.locator(`#${id}`).getAttribute('aria-label')) ?? '') : '';
  };
  await map.press('PageDown');
  const labels = [await current()];
  for (;;) {
    await map.press('PageDown');
    const label = await current();
    if (label === labels[0]) return labels;
    labels.push(label);
  }
}

/** Two or more facilities with one position on record. */
const together = [...new Map(assets.map(({ point }) => [point.join(), point])).values()]
  .map((point) => assets.filter((asset) => asset.point.join() === point.join()))
  .find((found) => found.length > 1);

test('the keyboard reaches every facility, zoomed out and zoomed in', async ({ page }) => {
  test.slow();
  await openMap(page);
  for (const zooms of [0, 5]) {
    for (let count = 0; count < zooms; count++) await mapOf(page).press('+');
    const labels = await walk(page);
    expect(labels.reduce((sum, label) => sum + countIn(label), 0)).toBe(assets.length);
  }
});

test('arrow keys go to the marks around, and Enter opens one', async ({ page }) => {
  await openMap(page);
  const map = mapOf(page);
  await map.press('ArrowDown');
  const first = await map.getAttribute('aria-activedescendant');
  expect(first).not.toBeNull();
  await map.press('ArrowUp');
  await map.press('ArrowUp');
  expect(await map.getAttribute('aria-activedescendant')).not.toBe(first);

  // Enter zooms in until a mark stands for one facility, or lists the ones at one point.
  const list = page.getByRole('dialog');
  const chosen = marksOf(page).filter({ has: page.locator('.map-view-chosen') });
  for (let turn = 0; turn < 12; turn++) {
    await map.press('Enter');
    if ((await list.count()) || (await chosen.count())) break;
    await expect(map).toBeFocused();
  }
  if (await list.count()) {
    await expect(list.getByRole('list').getByRole('button').first()).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(chosen).toHaveCount(1);
  await expect(map).toBeFocused();
  await expect(page.getByText('Nothing is chosen')).toBeHidden();
});

test('a zoom with the keyboard keeps the mark in place and says what is in view', async ({
  page,
}) => {
  await openMap(page);
  const map = mapOf(page);
  await map.press('PageDown');
  await atRest(page);
  const place = async () => {
    const id = await map.getAttribute('aria-activedescendant');
    const box = id ? await page.locator(`#${id}`).boundingBox() : null;
    return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const before = await place();
  await map.press('+');
  await atRest(page);
  await expect(
    page.getByRole('status').filter({ hasText: /^Zoomed in\. .+ in view\./ }),
  ).toBeAttached();
  const after = await place();
  expect(before && after).toBeTruthy();
  // A ring can part into the marks that it stood for, a few pixels from its middle.
  expect(
    Math.hypot((after?.x ?? 0) - (before?.x ?? 0), (after?.y ?? 0) - (before?.y ?? 0)),
  ).toBeLessThan(40);
});

test('presses lead from a ring to a facility', async ({ page }) => {
  await openMap(page);
  const list = page.getByRole('dialog');
  for (let turn = 0; turn < 12; turn++) {
    const { scale } = await readView(page);
    const ring = await inView(page, /\d/);
    if (!ring) break;
    await activate(ring);
    if (await list.count()) break;
    await expect.poll(async () => (await readView(page)).scale).toBeGreaterThan(scale);
    await atRest(page);
  }
  const one = (await list.count())
    ? list.getByRole('list').getByRole('button').first()
    : await inView(page, /^$/);
  await activate(one as Locator);
  await expect(page.getByText('Nothing is chosen')).toBeHidden();
});

test('a press beside a small mark counts for it', async ({ page }) => {
  // One that stands alone, in the middle of the map.
  const distance = (a: Asset, b: Asset) =>
    Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]);
  const alone = assets.reduce((best, asset) => {
    const room = (one: Asset) =>
      Math.min(...assets.filter((other) => other !== one).map((other) => distance(one, other)));
    return room(asset) > room(best) ? asset : best;
  });
  await openMap(page, `?at=${alone.point.map((value) => value.toFixed(3)).join()},400`);
  const { x, y } = (await readView(page)).toScreen(alone.point);
  await press(page, { x: x + 14, y: y + 13 });
  await expect(page.getByRole('status').filter({ hasText: alone.name })).toBeVisible();
});

test('facilities at one point open a list, and each can be chosen there', async ({ page }) => {
  test.skip(!together, 'no two facilities have one position on record');
  const [{ point }, ...others] = together as [Asset, ...Asset[]];
  await openMap(page, `?at=${point.map((value) => value.toFixed(3)).join()},2400`);
  const { x, y } = (await readView(page)).toScreen(point);
  await press(page, { x, y });
  const list = page.getByRole('dialog');
  await expect(list).toHaveAccessibleName(/^\d+ facilities /);
  for (const { name } of together ?? [])
    await expect(list.getByRole('button', { name })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(mapOf(page)).toBeFocused();

  await press(page, { x, y });
  const last = others.at(-1) as Asset;
  await activate(list.getByRole('button', { name: last.name }));
  await expect(list).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: last.name })).toBeVisible();
  // The others at the point have stepped aside, and can still be pressed.
  await expect(
    marksOf(page).filter({ has: page.locator('.map-view-chosen') }),
  ).toHaveAccessibleName(new RegExp(`^${escape(last.name)}, chosen`));
});
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('a chosen facility that a filter hides is named on the map, with a way back', async ({
  page,
}) => {
  const [asset] = assets as [Asset];
  const other = assets.find(({ layer }) => layer !== asset.layer) as Asset;
  await openMap(page, `?record=${asset.id}&layer=${other.layer}`);
  const notice = page.getByText(`${asset.name} is chosen, but the filters hide it.`);
  await expect(notice).toBeVisible();
  const chosen = marksOf(page).filter({ has: page.locator('.map-view-chosen') });
  await expect(chosen).toHaveCount(0);
  await activate(page.getByRole('button', { name: 'Clear the filters' }));
  await expect(notice).toBeHidden();
  await expect(chosen).toHaveCount(1);
  await expect(page).toHaveURL(`/map-trial?record=${asset.id}`);
});

test('filters that nothing fits are said, and can be cleared', async ({ page }) => {
  await openMap(page, '?q=zzzz');
  await expect(marksOf(page)).toHaveCount(0);
  await expect(page.getByText('No facility on the map fits the filters.')).toBeVisible();
  await activate(page.getByRole('button', { name: 'Clear the filters' }));
  await expect(marksOf(page)).not.toHaveCount(0);
});

test('a press on the land of a state shows that state alone', async ({ page }) => {
  // A large state with few facilities, so that there is land to press.
  const { id, name } = states.find((state) => state.id === 'borno') as (typeof states)[number];
  await openMap(page);
  await activate(page.getByRole('button', { name: 'Whole country', exact: true }));
  await atRest(page);
  const { x, y } = (await readView(page)).toScreen([12.3, 11.2]);
  await press(page, { x, y });
  await expect(page).toHaveURL(`/map-trial?state=${id}`);
  await expect(mapOf(page).locator('.map-view-name-here')).toHaveText(name);
  const inState = assets.filter((asset) => asset.states.includes(id));
  const labels = await marksOf(page).evaluateAll((all) =>
    all.map((mark) => mark.getAttribute('aria-label') ?? ''),
  );
  expect(labels.reduce((sum, label) => sum + countIn(label), 0)).toBe(inState.length);
});

test('a map that changes its size still shows the whole state, and the address says no more', async ({
  page,
}) => {
  const { id } = states.find((state) => state.id === 'borno') as (typeof states)[number];
  await openMap(page);
  await activate(page.getByRole('button', { name: 'Whole country', exact: true }));
  await atRest(page);
  await press(page, (await readView(page)).toScreen([12.3, 11.2]));
  await expect(page).toHaveURL(`/map-trial?state=${id}`);
  const before = await readView(page);
  // A phone that is turned, or words below the map that take another line.
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  await page.setViewportSize({ width: Math.round(width * (isPhone() ? 0.8 : 0.5)), height });
  await expect.poll(async () => (await readView(page)).scale).toBeLessThan(before.scale);
  await atRest(page);
  await expect(page).toHaveURL(`/map-trial?state=${id}`);
  await page.setViewportSize({ width, height });
  await expect.poll(async () => (await readView(page)).scale).toBeCloseTo(before.scale, 1);
  await expect(page).toHaveURL(`/map-trial?state=${id}`);
});

test('the address keeps the place, the scale and what is chosen', async ({ page }) => {
  await openMap(page);
  const { middle } = await readView(page);
  await mapOf(page).press('+');
  await mapOf(page).press('+');
  await mapOf(page).press('Shift+ArrowDown');
  await page.getByLabel('Facility', { exact: true }).selectOption((assets[0] as Asset).id);
  await mapOf(page).press('-');
  await expect(page).toHaveURL(/[?&]at=[\d.]+,[\d.]+,\d+/);
  await expect(page).toHaveURL(new RegExp(`record=${(assets[0] as Asset).id}`));
  const before = await readView(page);
  await page.reload();
  await expect(mapOf(page)).toBeVisible();
  const after = await readView(page);
  expect(Math.abs(after.scale / before.scale - 1)).toBeLessThan(0.01);
  const point = (assets[0] as Asset).point;
  expect(Math.abs(after.toScreen(point).x - before.toScreen(point).x)).toBeLessThan(2);
  expect(Math.abs(after.toScreen(point).y - before.toScreen(point).y)).toBeLessThan(2);
  expect(middle).toEqual(after.middle);
  await expect(marksOf(page).filter({ has: page.locator('.map-view-chosen') })).toHaveCount(1);
});

test('a place outside the map is not followed, and the page says so', async ({ page }) => {
  await openMap(page, '?at=60,60,100');
  await expect(page.getByText('asks for a place that is not on this map')).toBeVisible();
  await expect(marksOf(page)).not.toHaveCount(0);
});

test('a drag moves the map, and the wheel zooms at the pointer', async ({ page }) => {
  test.skip(isPhone(), 'a mouse');
  await openMap(page);
  const { middle, toScreen } = await readView(page);
  const place: [number, number] = [8, 9];
  const before = toScreen(place);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x + 60, middle.y - 30, { steps: 6 });
  await page.mouse.up();
  await atRest(page);
  const moved = (await readView(page)).toScreen(place);
  expect(moved.x - before.x).toBeCloseTo(60, 0);
  expect(moved.y - before.y).toBeCloseTo(-30, 0);
  // The end of a drag is no press on the state below.
  expect(new URL(page.url()).searchParams.get('state')).toBeNull();

  await page.mouse.move(moved.x, moved.y);
  const { scale } = await readView(page);
  await page.mouse.wheel(0, -300);
  await expect.poll(async () => (await readView(page)).scale).toBeGreaterThan(scale * 1.3);
  await atRest(page);
  const zoomed = (await readView(page)).toScreen(place);
  expect(Math.abs(zoomed.x - moved.x)).toBeLessThan(2);
  expect(Math.abs(zoomed.y - moved.y)).toBeLessThan(2);
});

test('a mouse button that is let go beside the map does not drag it later', async ({ page }) => {
  test.skip(isPhone(), 'a mouse');
  await openMap(page);
  const box = await mapOf(page).boundingBox();
  if (!box) throw new Error('The map is not shown');
  const { middle, toScreen } = await readView(page);
  const place: [number, number] = [8, 9];
  // So near to the edge that the map does not take it for a drag yet.
  await page.mouse.move(box.x + 1, middle.y);
  await page.mouse.down();
  await page.mouse.move(box.x - 2, middle.y);
  await page.mouse.up();
  await page.mouse.move(middle.x, middle.y, { steps: 8 });
  await atRest(page);
  expect((await readView(page)).toScreen(place)).toEqual(toScreen(place));
});

/** Moves fingers over the screen, from the first places to the last ones. */
async function swipe(page: Page, from: [number, number][], to: [number, number][]) {
  const browser = await page.context().newCDPSession(page);
  const steps = 10;
  const at = (step: number) =>
    from.map(([x, y], id) => {
      const [endX, endY] = to[id] as [number, number];
      return { id, x: x + ((endX - x) * step) / steps, y: y + ((endY - y) * step) / steps };
    });
  const send = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    touchPoints: ReturnType<typeof at>,
  ) => browser.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', at(0));
  for (let step = 1; step <= steps; step++) await send('touchMove', at(step));
  await send('touchEnd', []);
}

test('two fingers zoom, and one finger moves the map', async ({ page }) => {
  test.skip(!isPhone(), 'fingers');
  await openMap(page);
  const { middle, scale, toScreen } = await readView(page);
  const { x, y } = middle;
  const place: [number, number] = [6, 5];
  await swipe(page, [[x, y]], [[x - 50, y + 20]]);
  await atRest(page);
  const moved = (await readView(page)).toScreen(place);
  // The first few pixels only show that it is no press.
  expect(Math.abs(moved.x - toScreen(place).x + 50)).toBeLessThan(8);
  expect(await page.evaluate(() => scrollY)).toBe(0);

  await swipe(
    page,
    [
      [x - 30, y],
      [x + 30, y],
    ],
    [
      [x - 90, y],
      [x + 90, y],
    ],
  );
  await atRest(page);
  expect((await readView(page)).scale / scale).toBeCloseTo(3, 0);
  await expect(page.getByText('Nothing is chosen')).toBeVisible();
});

/** Waits until the page has come to rest after a swipe. */
const stopsScrolling = (page: Page) =>
  page.evaluate(async () => {
    for (let last = -1, same = 0; same < 10;) {
      await new Promise(requestAnimationFrame);
      same = scrollY === last ? same + 1 : 0;
      last = scrollY;
    }
  });

test('a map inside a page leaves the wheel and one finger to the page', async ({ page }) => {
  const counts = new Map(states.map(({ id }) => [id, 0]));
  for (const id of assets.flatMap((asset) => asset.states))
    counts.set(id, (counts.get(id) ?? 0) + 1);
  const [most] = [...counts].sort(([, a], [, b]) => b - a);
  await page.goto(`/states/${most?.[0]}`);
  const place = page.locator('.map-view-of-state').first();
  await place.scrollIntoViewIfNeeded();
  const map = place.getByRole('application');
  await expect(map).toBeVisible();
  const box = await map.boundingBox();
  if (!box) throw new Error('The map is not shown');
  const [x, y] = [box.x + box.width / 2, Math.min(box.y + 120, 600)];
  const scaleOf = async () => await map.locator('> g').first().getAttribute('transform');
  const before = await scaleOf();
  const scrolled = await page.evaluate(() => scrollY);
  if (isPhone()) await swipe(page, [[x, y]], [[x, y - 100]]);
  else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 100);
  }
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrolled + 50);
  await stopsScrolling(page);
  expect(await scaleOf()).toBe(before);

  const height = await page.evaluate(() => scrollY);
  const top = (await map.boundingBox())?.y ?? 0;
  if (isPhone())
    await swipe(
      page,
      [
        [x - 30, top + 60],
        [x + 30, top + 60],
      ],
      [
        [x - 90, top + 60],
        [x + 90, top + 60],
      ],
    );
  else {
    await page.mouse.move(x, top + 60);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -200);
    await page.keyboard.up('Control');
  }
  await expect.poll(scaleOf).not.toBe(before);
  expect(await page.evaluate(() => scrollY)).toBe(height);
});

test('a map that does not load keeps its picture and can be asked again', async ({
  page,
  pageErrors,
}) => {
  await page.route(groundFile, (route) => route.abort());
  await page.goto('/map-trial');
  await expect(page.getByRole('alert')).toContainText('The map did not load');
  await expect(page.getByRole('img', { name: 'Map of the facilities on record' })).toBeVisible();
  await page.unroute(groundFile);
  await activate(page.getByRole('button', { name: 'Try again' }));
  await expect(mapOf(page)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(pageErrors.every((error) => error.includes('Failed to load resource'))).toBe(true);
  pageErrors.length = 0;
});

test('the picture stands there while the map loads', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(recordsFile, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/map-trial');
  await expect(page.getByText('Loading the map')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Map of the facilities on record' })).toBeVisible();
  release();
  await expect(mapOf(page)).toBeVisible();
  await expect(page.getByText('Loading the map')).toBeHidden();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('a map is a picture with the outline, the marks and what they mean', async ({ page }) => {
    await page.goto('/map-trial');
    const picture = page.getByRole('img', { name: 'Map of the facilities on record' });
    await expect(picture).toBeVisible();
    await expect(picture.locator('use, .map-view-count').first()).toBeAttached();
    await expect(page.getByText(/marks show a town or an area, not a site/).first()).toBeVisible();
    // The page that has the map gives the credit in its own text, once.
    await page.goto('/map');
    await expect(page.locator('main').getByText(/^State borders: /)).toBeVisible();
  });
});

test('paper shows the same part of the map, arranged for a page, without the buttons', async ({
  page,
}) => {
  await openMap(page);
  await mapOf(page).press('+');
  const viewBox = () => mapOf(page).getAttribute('viewBox');
  const [before, view] = [await viewBox(), await readView(page)];
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeHidden();
  const [, , width = 0] = ((await viewBox()) ?? '').split(' ').map(Number);
  expect(width).toBeLessThanOrEqual(700);
  await expect(marksOf(page)).not.toHaveCount(0);
  // The names are readable: at most a little smaller than on the screen.
  const box = await mapOf(page).boundingBox();
  expect((box?.width ?? 0) / width).toBeGreaterThan(0.9);

  await page.emulateMedia({ media: null });
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await expect.poll(viewBox).toBe(before);
  expect((await readView(page)).scale).toBeCloseTo(view.scale, 3);
});

test('the map stays smooth with four times as many facilities', async ({ page }) => {
  test.slow();
  await page.route(recordsFile, async (route) => {
    const response = await route.fetch();
    const file = (await response.json()) as { records: Asset[] };
    // Three more of each, a little further away each time.
    const more = [1, 2, 3].flatMap((turn) =>
      file.records.map((record) => ({
        ...record,
        id: `${record.id}-${turn}`,
        point: [record.point[0] + 0.07 * turn, record.point[1] + 0.05 * (turn % 2 || -1)],
      })),
    );
    await route.fulfill({ response, json: { ...file, records: [...file.records, ...more] } });
  });
  await openMap(page);
  for (let count = 0; count < 3; count++) await mapOf(page).press('+');
  const { middle } = await readView(page);

  await page.evaluate(() => {
    const frames: number[] = [];
    Object.assign(window, { frames });
    let last = performance.now();
    const next = (now: number) => {
      frames.push(now - last);
      last = now;
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  });
  // A drag there and back, and a zoom out and in, as fast as a hand does it.
  await mapOf(page).evaluate(async (map, { x, y }) => {
    const pointer = (type: string, dx: number) =>
      map.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 1,
          pointerType: 'mouse',
          clientX: x + dx,
          clientY: y + dx / 3,
          bubbles: true,
        }),
      );
    const frame = () => new Promise(requestAnimationFrame);
    map.setPointerCapture = () => {};
    pointer('pointerdown', 0);
    for (let step = 0; step < 60; step++) {
      pointer('pointermove', 250 * Math.sin(step / 10));
      await frame();
    }
    pointer('pointerup', 0);
    for (let step = 0; step < 60; step++) {
      map.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: step < 30 ? 40 : -40,
          clientX: x,
          clientY: y,
          cancelable: true,
        }),
      );
      await frame();
    }
  }, middle);
  const frames = await page.evaluate(() =>
    (window as unknown as { frames: number[] }).frames.slice(1).sort((a, b) => a - b),
  );
  const at = (share: number) => frames[Math.floor(frames.length * share)] ?? Infinity;
  test.info().annotations.push({
    type: 'frames',
    description: `median ${at(0.5).toFixed(1)} ms, one in ten over ${at(0.9).toFixed(1)} ms`,
  });
  expect(at(0.5)).toBeLessThan(34);
});
