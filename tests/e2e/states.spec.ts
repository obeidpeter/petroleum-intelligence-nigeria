// What a reader does with the pages of the states in a browser. What the worker writes is checked in
// tests/unit/web/pages/states.test.ts, and what holds for every page in every-page.spec.ts.
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';
import { read, readAll } from './site-data.ts';

interface State {
  id: string;
  name: string;
  capital: string;
  zone: string;
}
interface Asset {
  id: string;
  name: string;
  layer: string;
  states: string[];
}
const states = read<State[]>('states.json');
const assets = readAll<Asset>('assets');
const inState = (id: string) => assets.filter((asset) => asset.states.includes(id));
const most = states.reduce((a, b) => (inState(b.id).length > inState(a.id).length ? b : a));
const empty = states.find(({ id }) => !inState(id).length) ?? most;

const listed = (page: Page) => page.locator('#states th[scope="row"]');
const words = (page: Page) => page.getByLabel('State or its capital');
const zone = (page: Page) => page.getByLabel('Zone', { exact: true });

test('a reader finds a state by its capital and goes on to a facility and its evidence', async ({
  page,
}) => {
  await page.goto('/states');
  await expect(listed(page)).toHaveCount(states.length);
  await words(page).pressSequentially(most.capital);
  await expect(listed(page)).toHaveCount(1);
  await listed(page).getByRole('link').click();
  await expect(page).toHaveURL(`/states/${most.id}`);
  await expectNoSidewaysScrolling(page);

  // The first words of the page lead to the kinds.
  const kind = page.locator('main .lede a').first();
  const place = await kind.getAttribute('href');
  await kind.click();
  const group = page.locator(place ?? '');
  await expect(group.locator('.table-group')).toBeInViewport();
  const link = group.locator('th[scope="row"] a').first();
  const name = await link.innerText();
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await page
    .locator('main .top')
    .getByRole('link', { name: /documents?$/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Evidence' })).toBeInViewport();
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(`/states/${most.id}${place}`);
});

test('the keyboard reaches the one state that is left', async ({ page }) => {
  await page.goto('/states');
  await islandsAreReady(page);
  await words(page).focus();
  await page.keyboard.type(empty.name);
  await expect(listed(page)).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(zone(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(listed(page).getByRole('link')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/states/${empty.id}`);
  await expect(page.getByRole('heading', { name: 'What that means' })).toBeVisible();
});

test('nothing found leads to the other zones', async ({ page }) => {
  const other = states.find((state) => state.zone !== most.zone) ?? most;
  await page.goto(`/states?zone=${most.zone}`);
  await words(page).fill(other.capital);
  await page.getByRole('link', { name: 'Look in all zones' }).click();
  await expect(listed(page).getByRole('link', { name: other.name })).toBeVisible();
  await expect(zone(page)).toHaveValue('');
});

test('a mark on the map of a state has a name, with the way to its record', async ({ page }) => {
  // A state with one facility that is no line has one mark.
  const single = states.find(({ id }) => {
    const [only, ...more] = inState(id);
    return only && !more.length && only.layer !== 'pipeline';
  });
  test.skip(!single, 'no state has one facility');
  const [only] = inState(single?.id ?? '');
  await page.goto(`/states/${single?.id}`);
  const map = page.locator('#map [data-island]');
  await map.scrollIntoViewIfNeeded();
  await expect(map).toHaveAttribute('data-ready');
  await map.getByRole('application').getByRole('button').click();
  await expect(map.getByRole('status').getByRole('link')).toHaveAttribute(
    'href',
    `/assets/${only?.id}`,
  );
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the list is filtered by a form, and the map is a picture', async ({ page }) => {
    await page.goto('/states');
    await zone(page).selectOption(most.zone);
    await page.getByRole('button', { name: 'Show the results' }).click();
    await expect(listed(page)).toHaveCount(
      states.filter((state) => state.zone === most.zone).length,
    );
    await listed(page).getByRole('link', { name: most.name }).click();
    await expect(page.getByRole('img', { name: `Map of ${most.name}` })).toBeVisible();
    // Nothing says what only a script can do or know.
    await expect(page.getByText('Press a mark')).toBeHidden();
    for (const text of await page.getByText('Every state in view is named').all())
      await expect(text).toBeHidden();
  });
});
