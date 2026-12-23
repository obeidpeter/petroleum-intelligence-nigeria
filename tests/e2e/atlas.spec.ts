import type { Page } from '@playwright/test';
import { directoryEntry, expect, expectNoHorizontalOverflow, test, textStart } from './fixtures.ts';
import { assets, layers, routes, stateNames } from './site-data.ts';

const map = (page: Page) => page.getByRole('group', { name: /Nigeria map/ });
/** The accessible name of a pin is the name of the asset and the precision of its position. */
const pin = (page: Page, name: string) =>
  map(page).getByRole('button', { name: textStart(`${name} · `) });
const profile = (page: Page) => page.getByRole('article', { name: 'Selected asset profile' });

test('a map pin is selected with Enter or Space and keeps the focus', async ({ page }) => {
  await page.goto('/#atlas');
  const [first, second] = assets;
  for (const [asset, key] of [
    [first, 'Enter'],
    [second, 'Space'],
  ] as const) {
    const name = asset?.name ?? '';
    await expect(pin(page, name)).toHaveAttribute('aria-pressed', 'false');
    await pin(page, name).focus();
    await page.keyboard.press(key);
    await expect(pin(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(pin(page, name)).toBeFocused();
    await expect(map(page).getByRole('button', { pressed: true })).toHaveCount(1);
    await expect(directoryEntry(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(profile(page).getByRole('heading', { name, exact: true })).toBeVisible();
  }
});

test('every layer has a switch, and its pins have its colour', async ({ page }) => {
  await page.goto('/#atlas');
  for (const layer of layers) {
    const inLayer = assets.filter((asset) => asset.layer === layer.id);
    for (const { name } of inLayer)
      await expect(pin(page, name).locator('.pin')).toHaveAttribute('fill', layer.colour);
    await page.getByRole('checkbox', { name: layer.label, exact: true }).uncheck();
    await expect(map(page).getByRole('button')).toHaveCount(assets.length - inLayer.length);
    await page.getByRole('checkbox', { name: layer.label, exact: true }).check();
  }
  await expect(map(page).getByRole('button')).toHaveCount(assets.length);
});

test('a roadmap links to the assets of its route', async ({ page }) => {
  for (const route of routes) {
    await page.goto(`/#founders/${route.id}`);
    const link = page.getByRole('link', { name: 'Explore related infrastructure' });
    await expect(link).toHaveAttribute('href', `#atlas/${route.atlasTarget}`);
    await link.click();
    await expect(map(page).getByRole('button')).not.toHaveCount(0);
  }
});

test('the selected pin is the last one, so that it is drawn on top', async ({ page }) => {
  await page.goto('/#atlas');
  const label = await map(page).getByRole('button').first().getAttribute('aria-label');
  const name =
    assets.find((asset) => label?.startsWith(`${asset.name} · `))?.name ?? 'no known asset';
  await expect(map(page).getByRole('button').last()).not.toHaveAccessibleName(label ?? '');
  await directoryEntry(page, name).click();
  await expect(map(page).getByRole('button').last()).toHaveAccessibleName(textStart(`${name} · `));
  await expect(directoryEntry(page, name)).toBeFocused();
});

test('no two sources of an asset have the same link text', async ({ page }) => {
  await page.goto('/#atlas');
  for (const { id, name } of assets) {
    await page.goto(`/#atlas/${id}`);
    await expect(profile(page).getByRole('heading', { name, exact: true })).toBeVisible();
    const links = await profile(page).getByRole('link').allInnerTexts();
    expect(new Set(links).size, name).toBe(links.length);
  }
});

test('zooming keeps the focus on the zoom controls', async ({ page }) => {
  await page.goto('/#atlas');
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  const zoomOut = page.getByRole('button', { name: 'Zoom out' });
  await expect(zoomOut).toBeDisabled();
  await zoomIn.focus();
  await page.keyboard.press('Enter');
  await expect(zoomOut).toBeEnabled();
  await expect(zoomIn).toBeFocused();
  for (let presses = 0; presses < 10 && (await zoomIn.isEnabled()); presses++)
    await page.keyboard.press('Enter');
  // The button that was pressed is disabled now.
  await expect(zoomIn).toBeDisabled();
  await expect(zoomOut).toBeFocused();
});

test('the atlas stays as it was left', async ({ page }) => {
  await page.goto('/#atlas');
  const name = assets[0]?.name ?? '';
  await page.getByLabel('Find by asset, state or area').fill(name);
  await directoryEntry(page, name).click();
  await page.getByRole('button', { name: 'List only' }).click();
  await page.evaluate(() => (location.hash = '#sources'));
  await expect(page.getByRole('heading', { level: 1, name: 'Sources & methods' })).toBeVisible();
  await page.evaluate(() => (location.hash = '#atlas'));
  await expect(page.getByLabel('Find by asset, state or area')).toHaveValue(name);
  await expect(profile(page).getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show map' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('atlas draws every state and lists every asset', async ({ page }) => {
  await page.goto('/#atlas');
  await expect(page.getByRole('heading', { level: 1, name: 'Infrastructure atlas' })).toBeVisible();

  const map = page.getByRole('group', { name: /Nigeria map/ });
  await expect(map).toBeVisible();
  const shapes = map.locator('path.state');
  await expect(shapes).toHaveCount(stateNames.length);
  const drawn = await shapes.evaluateAll((paths) =>
    paths
      .filter((path) => {
        const box = path.getBoundingClientRect();
        return box.width > 0 && box.height > 0;
      })
      .map((path) => path.querySelector('title')?.textContent),
  );
  expect(drawn.toSorted()).toEqual(stateNames.toSorted());
  await expect(map.getByRole('button')).toHaveCount(assets.length);
  await expect(map.locator('path.route')).toHaveCount(assets.filter((asset) => asset.route).length);

  const directory = page.getByRole('region', { name: 'Asset directory' });
  await expect(directory.getByRole('button')).toHaveCount(assets.length);
  for (const asset of assets) {
    const entry = directoryEntry(page, asset.name);
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText(asset.geography);
  }
  await expectNoHorizontalOverflow(page);
});
