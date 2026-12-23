import { expect, expectNoSidewaysScrolling, test } from './fixtures.ts';
import { read, readAll, today } from './site-data.ts';

interface Section {
  id: string;
  guide: string;
  title: string;
  order: number;
}
const sections = readAll<Section>('guide')
  .filter(({ guide }) => guide === 'about')
  .toSorted((a, b) => a.order - b.order);

test('a reader finds a section from the list at the top', async ({ page }) => {
  await page.goto('/');
  // The one in the header stands in a closed menu on a phone.
  await page.getByRole('contentinfo').getByRole('link', { name: 'About and method' }).click();
  await expect(page).toHaveURL('/about');
  const list = page.getByRole('navigation', { name: 'On this page' });
  await expect(list.getByRole('link')).toHaveText(sections.map(({ title }) => title));
  const last = sections.at(-1);
  await list.getByRole('link', { name: last?.title ?? '', exact: true }).click();
  await expect(page).toHaveURL(`/about#${last?.id}`);
  await expect(
    page.getByRole('heading', { name: last?.title ?? '', exact: true }),
  ).toBeInViewport();
  await expectNoSidewaysScrolling(page);
});

test('a copied citation names the site, the day and the address', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/about');
  await page.getByRole('button', { name: 'Copy the citation' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Citation copied.' })).toBeVisible();
  const shown = await page.locator('#about-citation').innerText();
  expect(shown).toContain('Petroleum Intelligence Nigeria');
  expect(shown).toContain(`opened on ${Number(today.slice(8))} `);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${shown} ${page.url()}`);
});

test('the page says when its data was checked', async ({ page }) => {
  await page.goto('/about');
  const { checkedOn } = read<{ checkedOn: string }>('site.json');
  await expect(page.getByRole('contentinfo')).toContainText(checkedOn.slice(0, 4));
});
