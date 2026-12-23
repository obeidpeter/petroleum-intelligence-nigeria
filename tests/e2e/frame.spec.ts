// What the frame gives to every page: islands, live forms, copying, old addresses, the way back.
// The pages in tests/fixtures/pages have one of each, so nothing here depends on a real page.
import { readAll, today } from './site-data.ts';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, islandsAreReady, test } from './fixtures.ts';
import type { Locator, Page, Route } from '@playwright/test';

const tools = (page: Page) => page.locator('#tools li');
const count = (page: Page) => page.locator('.live-form [role="status"]');
const words = (page: Page) => page.getByLabel('Words');
const island = (page: Page, section: string) => page.locator(`#${section} [data-island]`);

/** Holds back every request for a file until release() is called. */
async function holdBack(page: Page, pattern: string | RegExp) {
  const waiting: Route[] = [];
  let open = false;
  await page.route(pattern, (route) => {
    if (open) return route.continue();
    waiting.push(route);
    return undefined;
  });
  return async () => {
    open = true;
    for (const route of waiting) await route.continue();
  };
}

test.describe('islands', () => {
  test('one that is needed now starts by itself, and one further down when it comes near', async ({
    page,
  }) => {
    await page.goto('/workshop');
    await islandsAreReady(page);
    const now = island(page, 'now');
    await now.getByRole('button', { name: 'Add one' }).click();
    await expect(now.locator('output')).toHaveText('4');

    const far = island(page, 'far');
    await expect(far).not.toHaveAttribute('data-ready');
    await expect(far.locator('output')).toHaveText('5');
    await far.scrollIntoViewIfNeeded();
    await expect(far).toHaveAttribute('data-ready');
    await far.getByRole('button', { name: 'Add one' }).click();
    await expect(far.locator('output')).toHaveText('6');
  });

  test('one further down keeps the focus of a reader who gets there with the keyboard', async ({
    page,
  }) => {
    await page.goto('/workshop');
    await islandsAreReady(page);
    const field = island(page, 'far').getByLabel('Far');
    // As the Tab key does, but without a scroll of the page.
    await field.evaluate((element: HTMLElement) => element.focus({ preventScroll: true }));
    await expect(island(page, 'far')).toHaveAttribute('data-ready');
    await expect(field).toBeFocused();
    await page.keyboard.type('typed');
    await expect(island(page, 'far').locator('output')).toHaveText('5 typed');
  });

  test('what was typed before the script came is kept, and the part knows it', async ({ page }) => {
    const release = await holdBack(page, /counter\.island/);
    await page.goto('/workshop', { waitUntil: 'commit' });
    const remark = island(page, 'now').getByLabel('Remark');
    await remark.fill('two\nlines');
    const field = island(page, 'now').getByLabel('Now');
    await field.pressSequentially('ear');
    await field.press('Home');
    await field.press('l');
    await release();
    await expect(island(page, 'now')).toHaveAttribute('data-ready');
    await expect(field).toHaveValue('lear');
    await expect(field).toBeFocused();
    await expect(island(page, 'now').locator('output')).toHaveText('3 lear two lines');
    // Preact itself would empty this one when it takes over the elements.
    await expect(remark).toHaveValue('two\nlines');
    // The cursor stands where it was, after the first letter.
    await page.keyboard.type('i');
    await expect(field).toHaveValue('liear');
  });

  test('one that fails at the start keeps what the worker wrote', async ({ page, pageErrors }) => {
    await page.goto('/faulty');
    const broken = island(page, 'broken');
    await expect(broken).toHaveAttribute('data-failed');
    await expect(broken).toContainText('Written by the worker');
    await expect(broken.getByRole('button', { name: 'Never shown' })).toBeHidden();
    await expect(broken).toContainText('does not follow what you change here');
    // The others work.
    await island(page, 'healthy').getByRole('button', { name: 'Add one' }).click();
    await expect(island(page, 'healthy').locator('output')).toHaveText('2');
    expect(pageErrors.splice(0).join()).toContain('Broken on purpose');
  });

  test('one that fails later goes back to what the worker wrote', async ({ page, pageErrors }) => {
    await page.goto('/faulty');
    const fragile = island(page, 'fragile');
    await fragile.getByRole('button', { name: 'Break it' }).click();
    await expect(fragile).toHaveAttribute('data-failed');
    await expect(fragile).toContainText('Still correct </script>');
    await expect(fragile.getByRole('button', { name: 'Break it' })).toBeHidden();
    await expect(fragile.locator('.island-problem')).toHaveCount(1);
    await fragile.getByRole('button', { name: 'Load the page again' }).click();
    await expect(fragile).toHaveAttribute('data-ready');
    await expect(island(page, 'broken')).toHaveAttribute('data-failed');
    expect(pageErrors.splice(0).join()).toContain('Broken on purpose');
  });

  test('a script that does not load leaves the page readable', async ({ page, pageErrors }) => {
    await page.route(/counter\.island/, (route) => route.abort());
    await page.goto('/workshop');
    const now = island(page, 'now');
    await expect(now).toHaveAttribute('data-failed');
    await expect(now.locator('output')).toHaveText('3');
    await expect(now.getByRole('button', { name: 'Add one' })).toBeHidden();
    expect(pageErrors.splice(0).length).toBeGreaterThan(0);
  });

  test('without the script of the page, no control is shown that needs it', async ({
    page,
    pageErrors,
  }) => {
    await page.route(/\/assets\/app-/, (route) => route.abort());
    await page.goto('/workshop?q=saw');
    await expect(page.locator('html')).not.toHaveAttribute('data-script');
    await expect(page.locator('[data-needs-script]:visible')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show the results' }).click();
    await expect(page).toHaveURL(/q=saw/);
    await expect(tools(page)).toHaveText(['Handsaw', 'Band saw']);
    expect(pageErrors.splice(0).length).toBeGreaterThan(0);
  });

  test('a script that arrives and cannot run is as good as none', async ({ page, pageErrors }) => {
    await page.route(/\/assets\/app-/, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("Too old")' }),
    );
    await page.goto('/workshop');
    await expect(page.getByRole('button', { name: 'Show the results' })).toBeVisible();
    await expect(page.locator('[data-needs-script]:visible')).toHaveCount(0);
    expect(pageErrors.splice(0).join()).toContain('Too old');
  });

  test('a script that takes too long is not waited for, and may still come', async ({ page }) => {
    await page.clock.install();
    const release = await holdBack(page, /\/assets\/app-/);
    await page.goto('/workshop', { waitUntil: 'commit' });
    await expect(tools(page)).toHaveCount(6);
    const send = page.getByRole('button', { name: 'Show the results' });
    await expect(send).toBeHidden();
    await page.clock.runFor(5000);
    await expect(send).toBeVisible();
    await release();
    await expect(send).toBeHidden();
    await expect(page.getByRole('button', { name: 'Copy the words' })).toBeVisible();
  });
});

test.describe('live forms', () => {
  test('the list follows the reader, and so do the address, the title and the count', async ({
    page,
  }) => {
    await page.goto('/workshop');
    await islandsAreReady(page);
    await expect(page.getByRole('button', { name: 'Show the results' })).toBeHidden();
    await words(page).pressSequentially('saw');
    await expect(tools(page)).toHaveText(['Handsaw', 'Band saw']);
    await expect(page).toHaveURL('/workshop?q=saw');
    await expect(page).toHaveTitle('Workshop for tests: 2 tools');
    await expect(count(page)).toHaveText('2 of 6 tools');
    await expect(words(page)).toBeFocused();
    await expect(words(page)).toHaveValue('saw');

    await page.getByLabel('Group').selectOption('machine');
    await expect(tools(page)).toHaveText(['Band saw']);
    await expect(page).toHaveURL('/workshop?q=saw&group=machine');
    // The same address, opened by someone else.
    await page.reload();
    await expect(tools(page)).toHaveText(['Band saw']);
    await expect(page.getByLabel('Group')).toHaveValue('machine');

    await page.getByRole('link', { name: 'Clear the filters' }).click();
    await expect(page).toHaveURL('/workshop');
    await expect(tools(page)).toHaveCount(6);
    await expect(words(page)).toHaveValue('');
  });

  test('an emptied field leaves nothing in the address', async ({ page }) => {
    await page.goto('/workshop?q=saw');
    await words(page).fill('');
    await expect(page).toHaveURL('/workshop');
    await expect(tools(page)).toHaveCount(6);
    await expect(page.getByRole('link', { name: 'Clear the filters' })).toHaveCount(0);
  });

  test('of two quick changes the last one counts, whichever answer comes first', async ({
    page,
  }) => {
    await page.goto('/workshop');
    const cancelled: string[] = [];
    page.on('requestfailed', (request) => cancelled.push(new URL(request.url()).search));
    const release = await holdBack(page, /\?q=h$/);
    await words(page).fill('h');
    // The first request is on its way, and slow enough for the reader to be told.
    await expect(count(page)).toHaveText('Updating the list…');
    await words(page).fill('lathe');
    await expect(tools(page)).toHaveText(['Lathe']);
    expect(cancelled).toEqual(['?q=h']);
    await release();
    await page.waitForTimeout(300);
    await expect(tools(page)).toHaveText(['Lathe']);
    await expect(page).toHaveURL('/workshop?q=lathe');
    await expect(count(page)).toHaveText('1 of 6 tools');
  });

  test('a change that is taken back leaves the page as it was', async ({ page }) => {
    await page.goto('/workshop');
    await islandsAreReady(page);
    const release = await holdBack(page, /\?q=h$/);
    await words(page).fill('h');
    await expect(count(page)).toHaveText('Updating the list…');
    await words(page).fill('');
    await expect(count(page)).toHaveText('6 of 6 tools');
    await release();
    await page.waitForTimeout(300);
    await expect(tools(page)).toHaveCount(6);
    await expect(page.locator('#tools')).not.toHaveAttribute('aria-busy');
  });

  test('islands in the results end and start with them', async ({ page }) => {
    await page.addInitScript(() => {
      const notes: string[] = [];
      Object.assign(window, { notes });
      addEventListener('counter', (event) => notes.push((event as CustomEvent<string>).detail));
    });
    const notes = () =>
      page.evaluate(() =>
        (window as unknown as { notes: string[] }).notes.filter((note) => /^Results/.test(note)),
      );
    await page.goto('/workshop');
    await expect.poll(notes).toEqual(['Results starts']);
    await words(page).fill('saw');
    await expect.poll(notes).toEqual(['Results starts', 'Results ends', 'Results starts']);
    await expect(island(page, 'tools').locator('output')).toHaveText('2');
  });

  test('what was typed before the script came filters the list as soon as it is there', async ({
    page,
  }) => {
    const release = await holdBack(page, /\/assets\/app-/);
    await page.goto('/workshop', { waitUntil: 'commit' });
    await words(page).fill('chisel');
    await release();
    await expect(tools(page)).toHaveText(['Chisel']);
    await expect(words(page)).toHaveValue('chisel');
  });

  test('a notice about the address stays until the reader changes something', async ({ page }) => {
    await page.goto('/workshop?group=glue');
    await islandsAreReady(page);
    await page.waitForTimeout(400);
    await expect(page.getByText('asks for the group “glue”')).toBeVisible();
    await expect(page).toHaveURL('/workshop?group=glue');
    // After that it is about an address that is gone.
    await words(page).fill('saw');
    await expect(tools(page)).toHaveText(['Handsaw', 'Band saw']);
    await expect(page.getByText('asks for the group “glue”')).toHaveCount(0);
    await expect(page).toHaveURL('/workshop?q=saw');
  });

  test('a newer answer brings its own notice', async ({ page }) => {
    await page.goto('/workshop?group=glue');
    await islandsAreReady(page);
    await words(page).fill('x'.repeat(30));
    await expect(page.getByText('The words in the link are too long')).toBeVisible();
    await expect(page.getByText('asks for the group “glue”')).toHaveCount(0);
  });

  test('the Back button after a jump on the page shows what its address says', async ({ page }) => {
    await page.goto('/workshop');
    await islandsAreReady(page);
    const group = page.getByLabel('Group');
    await group.selectOption('hand');
    await expect(tools(page)).toHaveCount(3);
    // A link to a place on the page adds a step to the history, and a filter does not.
    await page.getByRole('link', { name: 'Skip to the page' }).press('Enter');
    await expect(page).toHaveURL('/workshop?group=hand#main');
    await group.selectOption('');
    await words(page).fill('lathe');
    await expect(page).toHaveURL('/workshop?q=lathe');
    await page.goBack();
    await expect(page).toHaveURL('/workshop?group=hand');
    await expect(tools(page)).toHaveText(['Hammer', 'Handsaw', 'Chisel']);
    await expect(group).toHaveValue('hand');
    await expect(words(page)).toHaveValue('');
    await page.goForward();
    await expect(tools(page)).toHaveText(['Lathe']);
    await expect(words(page)).toHaveValue('lathe');
  });

  test('when no answer comes the reader can try again', async ({ page, pageErrors }) => {
    await page.goto('/workshop');
    await islandsAreReady(page);
    await page.route(/\?q=drill/, (route) => route.abort());
    await words(page).fill('drill');
    await expect(page.getByRole('alert')).toContainText('The list could not be updated');
    await expect(tools(page)).toHaveCount(6);
    await page.unroute(/\?q=drill/);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page).toHaveURL('/workshop?q=drill&group=');
    await expect(tools(page)).toHaveText(['Drill press']);
    expect(pageErrors.splice(0).length).toBeGreaterThan(0);
  });

  test('the way back shows the list that the reader left', async ({ page }) => {
    await page.goto('/workshop');
    await words(page).fill('saw');
    await expect(tools(page)).toHaveCount(2);
    await page.goto('/about');
    await page.goBack();
    await expect(page).toHaveURL('/workshop?q=saw');
    await expect(words(page)).toHaveValue('saw');
    await expect(tools(page)).toHaveText(['Handsaw', 'Band saw']);
    await expect(count(page)).toHaveText('2 of 6 tools');
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('forms are sent with their button', async ({ page }) => {
    await page.goto('/workshop');
    await words(page).fill('saw');
    await page.getByLabel('Group').selectOption('hand');
    await page.getByRole('button', { name: 'Show the results' }).click();
    await expect(tools(page)).toHaveText(['Handsaw']);
    await expect(page.getByLabel('Group')).toHaveValue('hand');
    await page.getByLabel('Note').fill('₦5 & more');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('#note')).toHaveText('You wrote: ₦5 & more');
    // What was sent is no part of the address.
    await expect(page).toHaveURL('/workshop');
  });
});

test.describe('copying', () => {
  const status = (button: Locator) => button.locator('xpath=..').getByRole('status');

  test('a button copies a text or the address, and says so', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/workshop?group=hand');
    const copied = () => page.evaluate(() => navigator.clipboard.readText());
    const text = page.getByRole('button', { name: 'Copy the words' });
    await text.click();
    await expect(status(text)).toHaveText('Copied.');
    expect(await copied()).toBe('Words to copy.');
    await page.getByRole('button', { name: 'Copy the address' }).click();
    await expect(status(text)).toHaveText('Address copied.');
    expect(await copied()).toBe(page.url());
  });

  test('when the browser refuses, the reader is told what to do', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
    });
    await page.goto('/workshop');
    const button = page.getByRole('button', { name: 'Copy the words' });
    await button.click();
    await expect(status(button)).toContainText('Select the text instead');
  });
});

test.describe('the find box', () => {
  const field = (page: Page) => page.locator('#workshop-find');
  // The page has other fields with options.
  const list = (page: Page) => page.getByRole('listbox', { name: 'Suggestions' });
  const hits = (page: Page) => list(page).getByRole('option');

  test('the keyboard goes through the names that fit and opens one', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/workshop');
    await field(page).pressSequentially('hamm');
    await expect(hits(page).filter({ hasText: 'Hammer Tool' })).toHaveCount(1);
    await expect(field(page)).toHaveAttribute('aria-expanded', 'true');
    const marked = list(page).getByRole('option', { selected: true });
    await expect(marked).toHaveCount(0);
    // Other pages of the site can have names that fit too.
    const names = await hits(page).allTextContents();
    for (const name of names) {
      await page.keyboard.press('ArrowDown');
      await expect(marked).toHaveText(name);
      const id = await marked.getAttribute('id');
      await expect(field(page)).toHaveAttribute('aria-activedescendant', id ?? '?');
    }
    const { violations } = await new AxeBuilder({ page }).include('[data-find]').analyze();
    expect(violations).toEqual([]);
    // Past the end nothing is marked, and Enter would search.
    await page.keyboard.press('ArrowDown');
    await expect(marked).toHaveCount(0);
    await expect(field(page)).not.toHaveAttribute('aria-activedescendant');
    await page.keyboard.press('ArrowUp');
    await expect(marked).toHaveText(names.at(-1) ?? '?');
    await expect(field(page)).toBeFocused();
    const address = await marked.getAttribute('href');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(address ?? '?');
  });

  test('Escape closes the list, and so does leaving the field', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/workshop');
    await field(page).fill('drill');
    await expect(list(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(list(page)).toBeHidden();
    await expect(field(page)).toHaveValue('drill');
    await expect(field(page)).toHaveAttribute('aria-expanded', 'false');
    await field(page).fill('lathe');
    await expect(list(page)).toBeVisible();
    await page.getByRole('heading', { level: 1 }).click();
    await expect(list(page)).toBeHidden();
    await field(page).fill('hammer');
    await hits(page).filter({ hasText: 'Hammer Tool' }).click();
    await expect(page).toHaveURL('/about');
  });

  test('without an answer it is still a form', async ({ page, pageErrors }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.route('**/api/find**', (route) => route.abort());
    await page.goto('/workshop');
    const asked = page.waitForEvent('requestfailed');
    await field(page).fill('saw');
    await asked;
    await expect(hits(page)).toHaveCount(0);
    await field(page).press('Enter');
    await expect(page).toHaveURL('/search?q=saw');
    // The browser reports the request, and the search page may not be built yet.
    pageErrors.splice(0);
  });
});

test('old addresses lead to the new pages', async ({ page, pageErrors }) => {
  const [asset] = readAll<{ id: string }>('assets');
  const [route] = readAll<{ id: string }>('routes');
  const addresses = {
    '/#overview': '/',
    '/#atlas': '/map',
    [`/#atlas/${asset?.id}`]: `/map?asset=${asset?.id}`,
    '/#founders': '/business',
    [`/#founders/${route?.id}`]: `/business/${route?.id}`,
    '/#sources': '/sources',
    '/#assistant': '/ask',
    '/#atlas/%22%3E%3Cscript%3E': '/map',
    '/#atlas//other.example': '/map',
  };
  for (const [from, to] of Object.entries(addresses)) {
    await page.goto('about:blank');
    await page.goto(from);
    await expect(page, from).toHaveURL(to);
  }
  // Anything else after the "#" is left alone.
  for (const address of ['/#main', '/#constructor', '/about#sources']) {
    await page.goto('about:blank');
    await page.goto(address);
    await page.waitForTimeout(100);
    await expect(page).toHaveURL(address);
  }
  // Some of these pages may not be built yet, which the browser reports.
  expect(pageErrors.splice(0).filter((error) => !/status of 404/.test(error))).toEqual([]);
});

test('a page that comes back on another day is loaded again, once', async ({
  browser,
  baseURL,
}) => {
  // A page of its own, because the clock of the other tests hides how a page was reached.
  const context = await browser.newContext({ baseURL: baseURL ?? '' });
  const page = await context.newPage();
  await page.addInitScript(
    (noon) => {
      const day = 24 * 60 * 60 * 1000;
      const RealDate = Date;
      window.Date = class extends RealDate {
        constructor(moment = noon + Number(localStorage.getItem('days')) * day) {
          super(moment);
        }
      } as DateConstructor;
    },
    Date.parse(`${today}T11:00:00Z`),
  );
  let visits = 0;
  await page.route('**/about', (route) => {
    visits++;
    return route.continue();
  });
  /** How often the page is asked for when the reader leaves it and comes back. */
  const comeBack = async (days: number) => {
    await page.goto('/about');
    await page.goto('/');
    await page.evaluate((value) => localStorage.setItem('days', String(value)), days);
    visits = 0;
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Long enough for a page that loads itself again and again.
    await page.waitForTimeout(700);
    await expect(page).toHaveURL('/about');
    return visits;
  };
  const sameDay = await comeBack(0);
  // The worker of these tests stays on the old day, so a page that kept comparing would load for
  // ever.
  expect(await comeBack(1)).toBe(sameDay + 1);
  // The clock of the reader is wrong.
  expect(await comeBack(-3)).toBe(sameDay);
  await context.close();
});

test('a tab that stays open over midnight gets the new day', async ({ page }) => {
  const now = Date.parse(`${today}T11:00:00Z`);
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  /** What the browser does when the reader comes back to the tab. */
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const offer = page.getByText('A new day has begun');
  await page.goto('/workshop');
  await islandsAreReady(page);
  await page.evaluate(() => Object.assign(window, { isOld: true }));
  const isOld = () => page.evaluate(() => 'isOld' in window);
  await comeBack();
  expect(await isOld()).toBe(true);

  // What was typed is not thrown away.
  await page.getByLabel('Note').fill('Half a sentence');
  await page.clock.setSystemTime(now + 24 * 60 * 60 * 1000);
  await comeBack();
  await expect(offer).toBeVisible();
  await expect(page.getByLabel('Note')).toHaveValue('Half a sentence');
  await page.getByLabel('Note').fill('');
  await Promise.all([page.waitForEvent('load'), comeBack()]);
  await expect.poll(isOld).toBe(false);
  await expect(offer).toBeHidden();
  // The worker of these tests stays on the old day. That is no reason to load again.
  await page.evaluate(() => Object.assign(window, { isOld: true }));
  await comeBack();
  await page.waitForTimeout(300);
  expect(await isOld()).toBe(true);
});

test('a page on a slow connection can be read before its scripts arrive', async ({ page }) => {
  const release = await holdBack(page, /\/assets\/(app|draw|chunk|counter)/);
  await page.goto('/workshop', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(tools(page)).toHaveCount(6);
  await expect(island(page, 'now').locator('output')).toHaveText('3');
  // The place of a control is kept, so that nothing moves when it comes.
  const field = island(page, 'now').locator('output');
  const before = await field.boundingBox();
  await release();
  await expect(island(page, 'now')).toHaveAttribute('data-ready');
  expect(await field.boundingBox()).toEqual(before);
});

test('the theme that the reader picked is there before the page is drawn', async ({ page }) => {
  await holdBack(page, /\/assets\/app-/);
  const theme = page.locator('html');
  await page.goto('/about', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(theme).not.toHaveAttribute('data-theme');
  for (const [stored, applied] of [
    ['dark', 'dark'],
    ['light', 'light'],
    ['"><script>', undefined],
  ] as const) {
    await page.evaluate((value) => localStorage.setItem('theme', value), stored);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (applied) await expect(theme).toHaveAttribute('data-theme', applied);
    else await expect(theme).not.toHaveAttribute('data-theme');
  }
});

test('the skip link moves the focus past the navigation', async ({ page }) => {
  await page.goto('/about');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to the page' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('a printed page names its address, filters included', async ({ page }) => {
  await page.goto('/workshop');
  await words(page).fill('saw');
  await expect(tools(page)).toHaveCount(2);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-print-address]')).toHaveText(page.url());
  // The list itself says what it is limited to. A reader of paper has no fields to look at.
  await expect(page.getByText('Only: saw.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Clear the filters' })).toHaveCount(0);
});

test('an unknown address shows a page that leads back', async ({ page, pageErrors }) => {
  // The second one looks like a file, but the browser says that a person opened it.
  for (const address of ['/nope', '/v1.2']) {
    const response = await page.goto(address);
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { level: 1, name: 'There is no page at this address' }),
    ).toBeVisible();
    // The browser itself reports the status of the page, and nothing else may be wrong.
    expect(pageErrors.splice(0)).toEqual([expect.stringMatching(/status of 404/)]);
  }
  await page.getByRole('main').getByRole('link', { name: 'Start page' }).click();
  await expect(page).toHaveURL('/');
});

test('a page that cannot be made says so with an id', async ({ page, pageErrors }) => {
  const response = await page.goto('/workshop/broken');
  expect(response?.status()).toBe(500);
  await expect(page.getByRole('main')).toContainText(/Request id\s*[0-9a-f-]{36}/);
  expect(pageErrors.splice(0)).toEqual([expect.stringMatching(/status of 500/)]);
});
