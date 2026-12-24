// The page of the map: the filters, the list, the record and the address follow each other. The map
// itself is tested in map.spec.ts. What to expect comes from data/.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { read, readAll } from './site-data.ts';

interface Asset {
  id: string;
  name: string;
  layer: string;
  states: string[];
  status: string;
  point: [number, number];
  description: string;
}
const assets = readAll<Asset>('assets');
const states = read<{ id: string; name: string }[]>('states.json');
const layers = read<{ id: string; label: string }[]>('layers.json');
const sample = (fits: (asset: Asset) => boolean): Asset => {
  const found = assets.find(fits);
  if (!found) throw new Error('No facility on record is like this');
  return found;
};
const nameOf = (id: string) => states.find((state) => state.id === id)?.name ?? '';
const one = sample((asset) => asset.states.length === 1);
const pair = sample((asset) =>
  assets.some(({ id, point }) => id !== asset.id && String(point) === String(asset.point)),
);
const twin = sample(({ id, point }) => id !== pair.id && String(point) === String(pair.point));

const isPhone = () => test.info().project.name === 'phone';
const listOf = (page: Page) => page.getByRole('list', { name: 'Facilities' });
const entryOf = (page: Page, { id }: Asset) =>
  listOf(page).locator(`a[href^="/map?asset=${id}&"], a[href="/map?asset=${id}"]`);
const countOf = (page: Page) => page.locator('#map-count');
const titleOf = (page: Page) => page.locator('#map-record').getByRole('heading', { level: 2 });
const mapMessage = (page: Page) => page.locator('.map-view-message');
/** On a phone one of three stands below the map. A wide screen shows all of them. */
const openTab = async (page: Page, name: RegExp) => {
  if (isPhone()) await page.getByRole('button', { name }).tap();
};

/** For a test in which a file does not load. The browser writes that into its console. */
const forgetFailedLoads = (errors: string[]) => {
  const others = errors.filter((text) => !text.includes('Failed to load resource'));
  errors.splice(0, errors.length, ...others);
};

/** The page, once it follows the reader without asking the worker again. */
async function openAtlas(page: Page, query = '') {
  const records = page.waitForResponse('**/data/v1/map/records.json*');
  await page.goto(`/map${query}`);
  await records;
  await expect(page.getByRole('application')).toBeVisible();
}

test('the list, the count and the address follow what is typed', async ({ page }) => {
  await openAtlas(page);
  await expect(countOf(page)).toHaveText(`${assets.length} facilities from public sources`);
  await page.getByLabel('Name or operator').fill(one.name);
  await expect(countOf(page)).toHaveText(new RegExp(`^\\d+ of ${assets.length} facilities$`));
  await expect(entryOf(page, one)).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(one.name);
  await page.reload();
  await expect(page.getByLabel('Name or operator')).toHaveValue(one.name);
  await expect(entryOf(page, one)).toBeVisible();
  // The link that clears the filters is gone afterwards, so the count gets the focus.
  await page.getByRole('link', { name: 'Clear the filters' }).click();
  await expect(countOf(page)).toBeFocused();
  await expect(page).toHaveURL('/map');
});

test('a count is read out once after the typing, and not for each letter', async ({ page }) => {
  await openAtlas(page);
  const heard = page.locator('.map-side > [role="status"]');
  await page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    const place = document.querySelector('.map-side > [role="status"]');
    if (place)
      new MutationObserver(() => said.push(place.textContent)).observe(place, {
        childList: true,
        characterData: true,
        subtree: true,
      });
  });
  await page.getByLabel('Name or operator').pressSequentially('terminal', { delay: 60 });
  await expect(heard).toHaveText(new RegExp(`^\\d+ of ${assets.length} facilities`));
  const said = await page.evaluate(() => (window as unknown as { said: string[] }).said);
  expect(said.filter(Boolean)).toHaveLength(1);
});

test('a name that is chosen is said, and the next stop leads to its record', async ({ page }) => {
  test.skip(isPhone(), 'a phone goes to the record by itself');
  await openAtlas(page);
  await entryOf(page, one).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.map-side > [role="status"]')).toContainText(one.name);
  await page.keyboard.press('Tab');
  const link = page.getByRole('link', { name: `Go to the record of ${one.name}` });
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#map-record')).toBeFocused();
});

test('a number by status shows the facilities behind it, and the numbers stay', async ({
  page,
}) => {
  await openAtlas(page);
  await openTab(page, /^Record/);
  const idle = assets.filter(({ status }) => status === 'idle').length;
  const tally = page.locator('.map-tally');
  const before = await tally.innerText();
  await tally.getByRole('link', { name: 'Not running' }).click();
  await expect(page).toHaveURL(/[?&]status=idle/);
  await expect(countOf(page)).toHaveText(new RegExp(`^${idle} of ${assets.length} `));
  expect(await tally.innerText()).toContain(before.split('\n')[0]);
  await page.getByRole('link', { name: 'Show every status' }).click();
  await expect(countOf(page)).toHaveText(new RegExp(`^${assets.length} facilities`));
});

test('the map of a phone has one height, and its buttons cover no mark', async ({ page }) => {
  test.skip(!isPhone(), 'a wide screen has everything beside the map');
  await openAtlas(page);
  const boxOf = async (selector: string) => {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`${selector} is not shown`);
    return box;
  };
  const heights = new Set<number>();
  for (const tab of [/^Record/, /^List/, /^Layers/]) {
    await openTab(page, tab);
    heights.add(Math.round((await boxOf('.map-view-drawing')).height));
  }
  expect([...heights]).toHaveLength(1);
  const [tools, map] = [await boxOf('.map-view-tools'), await boxOf('.map-view-drawing')];
  expect(tools.y + tools.height).toBeLessThanOrEqual(map.y + 1);
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeInViewport({ ratio: 1 });
});

test('a facility opens beside the map, with its record, and the way back leads to its name', async ({
  page,
}) => {
  await openAtlas(page);
  await page.getByLabel('Name or operator').fill(one.name);
  await entryOf(page, one).click();
  await expect(titleOf(page)).toHaveText(one.name);
  await expect(page.locator('#map-record')).toContainText(one.description);
  await expect(page.locator('#map-record')).toContainText('What supports it');
  await expect(page).toHaveURL(new RegExp(`asset=${one.id}`));
  await expect(page).toHaveTitle(new RegExp(one.name.slice(0, 20).replace(/[()+]/g, '\\$&')));
  // A wide screen shows the record beside the list, so the keyboard stays where it was.
  if (isPhone()) {
    await expect(titleOf(page)).toBeFocused();
    await expect(listOf(page)).toBeHidden();
    await page.getByRole('button', { name: 'Back to the list' }).tap();
  }
  await expect(entryOf(page, one)).toBeFocused();
  await expect(entryOf(page, one)).toHaveAttribute('aria-current', 'true');
});

test('facilities at the same point lead to each other', async ({ page }) => {
  await openAtlas(page, `?asset=${pair.id}`);
  await page.locator('#map-record').getByRole('link', { name: twin.name, exact: true }).click();
  await expect(titleOf(page)).toHaveText(twin.name);
  await expect(titleOf(page)).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`asset=${twin.id}`));
});

test('a facility that a layer hides stays open, and the map says why it has no mark', async ({
  page,
}) => {
  await openAtlas(page, `?asset=${one.id}`);
  await openTab(page, /^Layers/);
  const label = layers.find(({ id }) => id === one.layer)?.label ?? '';
  await page.getByRole('checkbox', { name: label }).uncheck();
  await expect(mapMessage(page)).toContainText(`${one.name} is chosen, but the filters hide it.`);
  await expect(page.getByRole('checkbox', { name: label })).toHaveAccessibleName(/\d/);
  await expect(entryOf(page, one)).toHaveCount(0);
  await openTab(page, /^Record/);
  await expect(titleOf(page)).toHaveText(one.name);
  await mapMessage(page).getByRole('button', { name: 'Clear the filters' }).click();
  await expect(page.getByRole('application')).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`/map\\?asset=${one.id}(&at=[^&]*)?$`));
});

test('all layers can be unticked, and the address keeps that', async ({ page }) => {
  await openAtlas(page);
  await openTab(page, /^Layers/);
  await page.getByRole('button', { name: 'Untick all' }).click();
  await expect(mapMessage(page)).toContainText('No facility on the map fits the filters.');
  await expect(page).toHaveURL(/layers=none/);
  await page.reload();
  await openTab(page, /^Layers/);
  for (const box of await page.getByRole('checkbox').all()) await expect(box).not.toBeChecked();
  await page.getByRole('button', { name: 'Tick all' }).click();
  await openTab(page, /^List/);
  await expect(countOf(page)).toHaveText(new RegExp(`^${assets.length} facilities`));
});

test('the line above the map leads from the facility to its state and to the country', async ({
  page,
}) => {
  const [state = ''] = one.states;
  await openAtlas(page, `?asset=${one.id}`);
  const path = page.getByRole('navigation', { name: 'Place on the map' });
  await path.getByRole('link', { name: nameOf(state) }).click();
  await expect(titleOf(page)).toHaveText(nameOf(state));
  await expect(page).toHaveURL(new RegExp(`state=${state}`));
  await expect(path.getByText(nameOf(state), { exact: true })).toBeFocused();
  await openTab(page, /^List/);
  await expect(countOf(page)).toHaveText(
    new RegExp(`^${assets.filter(({ states: own }) => own.includes(state)).length} of `),
  );
  await path.getByRole('link', { name: 'Nigeria' }).click();
  // A phone opens with the south, so there the whole country is a view for the address.
  await expect(page).toHaveURL(isPhone() ? /\/map\?at=[^&]+$/ : '/map');
  await expect(countOf(page)).toHaveText(new RegExp(`^${assets.length} facilities`));
});

test('zooming to a facility leads the keyboard to the map', async ({ page }) => {
  await openAtlas(page, `?asset=${one.id}`);
  await page.getByRole('button', { name: 'Zoom to it' }).click();
  await expect(page.getByRole('application')).toBeFocused();
});

test('with large text the list ends above what follows the map', async ({ page }) => {
  await page.goto('/map');
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  const bottomOf = async (selector: string) => {
    const box = await page.locator(selector).boundingBox();
    return box ? box.y + box.height : NaN;
  };
  const list = await bottomOf('.map-side');
  const next = await page.getByRole('heading', { name: 'How to read the map' }).boundingBox();
  expect(list).toBeLessThanOrEqual(next?.y ?? 0);
});

test('the list is skipped with one key', async ({ page }) => {
  await openAtlas(page);
  await page.getByRole('link', { name: 'Skip the list' }).focus();
  await expect(page.getByRole('link', { name: 'Skip the list' })).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#map-middle')).toBeFocused();
});

test('without the records the filters are a form that the worker answers', async ({
  page,
  pageErrors,
}) => {
  await page.route('**/data/v1/map/records.json*', (route) => route.abort());
  await page.goto('/map');
  await expect(page.locator('.map-view').getByRole('alert')).toBeVisible();
  await page.getByLabel('Name or operator').fill(one.name);
  await expect(page.locator('.map-side')).toContainText('This is still the list from before');
  await page.getByRole('button', { name: 'Show the results' }).click();
  await expect(countOf(page)).toHaveText(new RegExp(`^\\d+ of ${assets.length} facilities$`));
  await entryOf(page, one).click();
  await expect(titleOf(page)).toHaveText(one.name);
  forgetFailedLoads(pageErrors);
});

test('one “Try again” wakes the list and the record together with the map', async ({
  page,
  pageErrors,
}) => {
  let isBroken = true;
  await page.route('**/data/v1/map/*.json*', (route) =>
    isBroken ? route.abort() : route.continue(),
  );
  await page.goto('/map');
  const problem = page.locator('.map-view').getByRole('alert');
  await expect(problem).toBeVisible();
  // The list and the map may ask one after the other. Both have to have failed.
  await page.waitForLoadState('networkidle');
  isBroken = false;
  await problem.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('application')).toBeVisible();
  // The list works out what is typed without asking the worker, and the record follows the list.
  await page.getByLabel('Name or operator').fill(one.name);
  await expect(countOf(page)).toHaveText(new RegExp(`^\\d+ of ${assets.length} facilities$`));
  await expect(page.locator('.map-side')).not.toContainText('This is still the list from before');
  await entryOf(page, one).click();
  await expect(titleOf(page)).toHaveText(one.name);
  forgetFailedLoads(pageErrors);
});

test('a record whose details do not load says so, and loads them on request', async ({
  page,
  pageErrors,
}) => {
  let isBroken = true;
  await page.route(`**/data/v1/map/records/${one.id}.json*`, (route) =>
    isBroken ? route.abort() : route.continue(),
  );
  await openAtlas(page);
  await page.getByLabel('Name or operator').fill(one.name);
  await entryOf(page, one).click();
  const record = page.locator('#map-record');
  await expect(record).toContainText('The rest of this record did not load.');
  await expect(record.getByRole('link', { name: 'Open the page' })).toBeVisible();
  isBroken = false;
  await record.getByRole('button', { name: 'Try again' }).click();
  await expect(record).toContainText(one.description);
  forgetFailedLoads(pageErrors);
});

test('the table follows its form and leads to the map with the same filters', async ({ page }) => {
  await page.goto('/map?view=list');
  const [state = ''] = one.states;
  await page.getByLabel('State', { exact: true }).selectOption(state);
  const own = assets.filter(({ states: list }) => list.includes(state));
  await expect(page.locator('#map-facilities tbody tr')).toHaveCount(own.length);
  await page.getByRole('link', { name: /on the map$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/map\\?state=${state}$`));
  await expect(countOf(page)).toHaveText(new RegExp(`^${own.length} of `));
});

test.describe('without a script', () => {
  test.use({ javaScriptEnabled: false });

  test('a facility is found with the form, read, and left again', async ({ page }) => {
    await page.goto('/map');
    await page.getByLabel('Name or operator').fill(one.name);
    await page.getByRole('button', { name: 'Show the results' }).click();
    // The answer is the list, so the page opens there.
    await expect(countOf(page)).toBeInViewport();
    await entryOf(page, one).click();
    await expect(titleOf(page)).toHaveText(one.name);
    await expect(page.locator('#map-record')).toContainText(one.description);
    await expect(page.locator('.map-place').getByRole('img').first()).toBeVisible();
    await page.getByRole('link', { name: 'Clear the filters' }).first().click();
    await expect(page).toHaveURL(new RegExp(`/map\\?asset=${one.id}$`));
  });
});
