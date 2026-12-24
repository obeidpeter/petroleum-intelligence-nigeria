// What a reader does with the page about the licensing round in a browser. What the worker writes on
// each day of a round is checked in tests/unit/web/pages/licensing.test.ts, and what holds for every
// page in every-page.spec.ts.
import type { Page } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';
import { readAll, today } from './site-data.ts';

interface Block {
  id: string;
  name: string;
  round: string;
  terrain: string;
}
interface Event {
  date?: string;
  round?: string;
  task?: string;
}
interface Section {
  id: string;
  paragraphs: { text: string }[];
}
const every = readAll<Block>('blocks');
const newest =
  every
    .map(({ round }) => round)
    .sort()
    .at(-1) ?? '';
const blocks = every.filter(({ round }) => round === newest);
const [block] = blocks;
if (!block) throw new Error('No blocks on record');
const sameTerrain = blocks.filter(({ terrain }) => terrain === block.terrain);

/** The last day to apply. */
const deadline =
  readAll<Event>('calendar')
    .filter(({ round, task }) => round === newest && task === 'apply')
    .map(({ date = '' }) => date)
    .sort()
    .at(-1) ?? '';
/** What the documents of the round say about the funding that an applicant shows. */
const funding = readAll<Section>('guide')
  .find(({ id }) => id === 'licensing-round-eligibility')
  ?.paragraphs.find(({ text }) => /not agree on the committed funding/.test(text))?.text;

const names = (page: Page) => page.locator('#block-list li[id]');
const field = (page: Page) => page.getByLabel('Name of the block');
const terrain = (page: Page) => page.getByLabel('Terrain');
const count = (page: Page) => page.locator('.live-form [role="status"]');

test('the first screen says what is open, and where the documents differ', async ({ page }) => {
  test.skip(today > deadline || !funding, 'Registration is over, so the top has other news');
  await page.goto('/licensing');
  await expect(page.locator('.licensing-lead').first()).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.licensing-lead').first()).toContainText('Registration closes');
  const link = page
    .locator('.licensing-status .notice')
    .getByRole('link', { name: /committed funding/ });
  await expect(link).toBeInViewport();
  await link.focus();
  await page.keyboard.press('Enter');
  const paragraph = page.getByText(funding ?? '');
  await expect(paragraph).toBeInViewport();
  await expectNoSidewaysScrolling(page);
});

test('a reader filters the blocks where they stand, and the address leads back there', async ({
  page,
}) => {
  await page.goto('/licensing');
  await islandsAreReady(page);
  await expect(names(page)).toHaveCount(blocks.length);
  await field(page).pressSequentially(block.name.toLowerCase());
  await expect(names(page)).toHaveText([block.name]);
  await expect(count(page)).toHaveText(`1 of ${blocks.length} blocks`);
  await expect(field(page)).toBeInViewport();
  await field(page).fill('');
  await terrain(page).selectOption({ label: block.terrain });
  await expect(names(page)).toHaveCount(sameTerrain.length);
  await expect(page).toHaveURL(/\/licensing\?terrain=[a-z-]+#blocks$/);

  // Somebody else opens the address.
  const address = page.url();
  await page.goto('/business');
  await page.goto(address);
  await expect(terrain(page)).toBeInViewport();
  await expect(names(page)).toHaveCount(sameTerrain.length);

  await page.getByRole('link', { name: 'Clear the filters' }).click();
  await expect(page).toHaveURL('/licensing#blocks');
  await expect(names(page)).toHaveCount(blocks.length);
  await expect(terrain(page)).toBeInViewport();
});

test('a link to a block leads to its name', async ({ page }) => {
  await page.goto(`/licensing#${block.id}`);
  await expect(page.locator(`[id="${block.id}"]`)).toBeInViewport();
  await expect(page.locator(`[id="${block.id}"]`)).toHaveText(block.name);
});

test('a link that asks for an unknown terrain leads from the notice to the blocks', async ({
  page,
}) => {
  await page.goto('/licensing?terrain=desert');
  await expect(page.locator('[data-notice-about="terrain"]')).toBeInViewport();
  await page.getByRole('link', { name: 'Go to the blocks' }).click();
  await expect(terrain(page)).toBeInViewport();
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('the button filters the blocks and leads back to them', async ({ page }) => {
    await page.goto('/licensing');
    await field(page).fill(block.name);
    await page.getByRole('button', { name: 'Show the results' }).click();
    await expect(names(page)).toHaveText([block.name]);
    await expect(names(page)).toBeInViewport();
  });
});
