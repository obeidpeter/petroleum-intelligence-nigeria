// The conversation on /ask as a reader has it. The answers come from the site itself, except where a
// test needs one that is late, broken or of another form. No wording of an answer stands here.
import AxeBuilder from '@axe-core/playwright';
import type { Page, Route } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';

const field = (page: Page) => page.locator('#question');
const answers = (page: Page) => page.locator('main .answer');
const titles = (page: Page) => page.locator('main .answer-title');
const status = (page: Page) => page.locator('main .sr[role="status"]');
const kept = 'Your question is kept.';

async function openAsk(page: Page, path = '/ask') {
  await page.goto(path);
  await islandsAreReady(page);
}
async function ask(page: Page, question: string) {
  await field(page).fill(question);
  await field(page).press('Enter');
}
const asked = (route: Route) => (route.request().postDataJSON() as { question: string }).question;
/** An answer of the form that the site gives, with this title. */
const reply = (title: string, more: object = {}) => ({
  json: {
    kind: 'answer',
    title,
    interpretation: '',
    blocks: [],
    citations: [],
    links: [],
    ...more,
  },
});

test('an answer appears under its question, gets the focus, and the field is ready again', async ({
  page,
}) => {
  await openAsk(page);
  const [example] = await page.locator('main button[name="q"]').all();
  const question = (await example?.getAttribute('value')) ?? '';
  await ask(page, question);
  await expect(titles(page)).toHaveCount(1);
  await expect(answers(page).getByRole('heading', { level: 2 })).toHaveText(
    `Question: ${question}`,
  );
  await expect(titles(page)).toBeFocused();
  await expect(titles(page)).toBeInViewport();
  // The focus reads the answer to a screen reader, so nothing says it a second time.
  await expect(status(page)).toHaveText('');
  await expect(field(page)).toHaveValue('');
  await expect(field(page)).toBeInViewport();
  await expectNoSidewaysScrolling(page);

  await ask(page, 'help');
  await expect(titles(page)).toHaveCount(2);
  await expect(titles(page).last()).toBeFocused();
  await expect(answers(page).last()).toBeInViewport();

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
});

test('the question is in the address behind the "#", and in no request but its own', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    requests.push(`${request.method()} ${request.url()} ${request.postData() ?? ''}`);
  });
  await openAsk(page);
  await ask(page, 'kilishi unmistakable?');
  await expect(titles(page)).toHaveCount(1);
  await expect(page).toHaveURL('/ask#q=kilishi%20unmistakable%3F');
  const naming = requests.filter((request) => request.includes('unmistakable'));
  expect(naming).toHaveLength(1);
  expect(naming[0]).toMatch(/^POST http:\/\/localhost:\d+\/api\/ask \{"question":"kilishi unm/);
});

test('an address with a question asks it, and a new one behind the "#" as well', async ({
  page,
}) => {
  await openAsk(page, '/ask#q=What%20does%20%E2%80%9Cbarrel%E2%80%9D%20mean%3F');
  await expect(titles(page)).toHaveCount(1);
  await expect(page.locator('.answer-question')).toHaveText('Question: What does “barrel” mean?');
  await page.evaluate(() => (location.hash = '#q=help'));
  await expect(titles(page)).toHaveCount(2);
  await expect(page.locator('.answer-question').last()).toHaveText('Question: help');
});

test('earlier answers are there after a link and Back, and at the same place', async ({
  browser,
}) => {
  // A page with the clock of the other tests does not say how the reader has come to it.
  const context = await browser.newContext();
  const page = await context.newPage();
  await openAsk(page);
  await ask(page, 'What does “barrel” mean?');
  await expect(titles(page)).toHaveCount(1);
  await ask(page, 'What does “condensate” mean?');
  await expect(titles(page)).toHaveCount(2);
  const before = await titles(page).allTextContents();
  const link = answers(page).last().locator('.answer-next a[href^="/"]').first();
  // It is out of the way of the field, as before a press.
  await link.hover();
  const y = await page.evaluate(() => scrollY);
  await link.click();
  await expect(page).not.toHaveURL(/\/ask/);
  await page.goBack();
  await expect(titles(page)).toHaveText(before);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y - 60);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(y + 60);

  // Loading the page again asks nothing again.
  let count = 0;
  await page.route('/api/ask', (route) => {
    count++;
    return route.continue();
  });
  await page.reload();
  await expect(titles(page)).toHaveText(before);
  expect(count).toBe(0);
  await context.close();
});

test('two questions sent quickly get their own answers, whichever comes first', async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('/api/ask', async (route) => {
    const question = asked(route);
    if (question === 'first') await held;
    await route.fulfill(reply(`About the ${question}`));
  });
  await openAsk(page);
  await ask(page, 'first');
  await expect(answers(page).first()).toContainText('Looking in the records');
  await ask(page, 'second');
  await expect(titles(page)).toHaveText(['About the second']);
  await expect(titles(page).first()).toBeFocused();
  // Whoever is typing keeps the field, and hears that the other answer is there.
  await field(page).fill('thi');
  release();
  await expect(titles(page)).toHaveText(['About the first', 'About the second']);
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('thi');
  await expect(status(page)).toHaveText('Answer: About the first');
});

test('a slow answer says so, and one that never comes gives the question back', async ({
  page,
}) => {
  await page.route('/api/ask', () => new Promise(() => {}));
  await openAsk(page);
  await page.clock.install();
  await ask(page, 'What is gas?');
  await page.clock.runFor(6000);
  await expect(answers(page)).toContainText('takes longer than usual');
  await page.clock.runFor(20_000);
  await expect(answers(page).getByRole('alert')).toContainText('did not come in time');
  await expect(answers(page)).toContainText(kept);
  await expect(field(page)).toHaveValue('What is gas?');
});

test('without a connection the question is kept, and can be sent again', async ({
  page,
  pageErrors,
}) => {
  await openAsk(page);
  await page.route('/api/ask', (route) => route.abort('internetdisconnected'));
  await ask(page, 'What does “barrel” mean?');
  await expect(answers(page).getByRole('alert')).toContainText('no connection');
  await expect(answers(page)).toContainText(kept);
  await expect(field(page)).toHaveValue('What does “barrel” mean?');
  await page.unroute('/api/ask');
  await answers(page).getByRole('button', { name: 'Try again' }).click();
  await expect(titles(page)).toHaveCount(1);
  await expect(answers(page)).toHaveCount(1);
  await expect(titles(page)).toBeFocused();
  // Nothing went wrong but the connection.
  expect(pageErrors.splice(0).every((error) => /net::ERR_INTERNET/.test(error))).toBe(true);
});

test('an error of the site, and words that are no answer, are said', async ({
  page,
  pageErrors,
}) => {
  const bodies: Record<string, Parameters<Route['fulfill']>[0]> = {
    broken: { status: 500, json: { error: 'Internal words', requestId: 'x' } },
    page: { status: 200, body: '<!doctype html><title>Sign in</title>' },
    empty: { json: {} },
  };
  await page.route('/api/ask', (route) => route.fulfill(bodies[asked(route)]));
  await openAsk(page);
  for (const [question, words] of [
    ['broken', 'could not answer just now'],
    ['page', 'form that this page cannot show'],
    ['empty', 'form that this page cannot show'],
  ] as const) {
    await ask(page, question);
    await expect(answers(page).last().getByRole('alert')).toContainText(words);
    await expect(answers(page).last()).toContainText(kept);
    await field(page).fill('');
  }
  await expect(page.locator('main')).not.toContainText('Internal words');
  pageErrors.splice(0);
});

test('an answer with parts that the page does not know shows their words', async ({ page }) => {
  await page.route('/api/ask', (route) =>
    route.fulfill(
      reply('A new form', {
        kind: 'forecast',
        blocks: [{ type: 'timeline', label: 'New steps', steps: [{ note: 'The first step' }] }],
        remark: 'One more remark',
      }),
    ),
  );
  await openAsk(page);
  await ask(page, 'What will come?');
  for (const words of ['A new form', 'New steps', 'The first step', 'One more remark'])
    await expect(answers(page)).toContainText(words);
});

test('a question that is empty or too long stays in the field with the reason', async ({
  page,
}) => {
  await openAsk(page);
  await field(page).press('Enter');
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page)).toBeFocused();
  const long = 'why '.repeat(120);
  await ask(page, long);
  await expect(page.locator('.ask-composer')).toContainText('too long');
  await expect(field(page)).toHaveValue(long);
  await expect(answers(page)).toHaveCount(0);
  await field(page).fill('help');
  await expect(field(page)).not.toHaveAttribute('aria-invalid', 'true');
});

test('another choice in the fields asks again in the same place', async ({ page }) => {
  await openAsk(page);
  await page.locator('main button[name="q"]').first().click();
  await expect(titles(page)).toHaveCount(1);
  const before = await titles(page).textContent();
  await answers(page).getByLabel('Compared with').focus();
  await answers(page).getByLabel('Compared with').selectOption('year');
  await expect(titles(page)).not.toHaveText(before ?? '');
  await expect(answers(page)).toHaveCount(1);
  await expect(answers(page).getByLabel('Compared with')).toBeFocused();
  await expect(answers(page).getByLabel('Compared with')).toHaveValue('year');
  await expect(status(page)).toHaveText(/^Answer: /);
  expect(decodeURIComponent(new URL(page.url()).hash)).toMatch(/^#q=How did /);

  // The fields come back with the answer.
  await page.reload();
  await expect(answers(page).getByLabel('Compared with')).toHaveValue('year');
});

test('a question that has no fields can be changed in words', async ({ page }) => {
  await openAsk(page);
  await ask(page, 'What does “barrel” mean?');
  await answers(page).getByRole('button', { name: 'Change the question' }).click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('What does “barrel” mean?');
});

test('a question back offers buttons that ask', async ({ page }) => {
  await page.route('/api/ask', (route) =>
    asked(route) === 'production'
      ? route.fulfill(
          reply('Which one?', {
            kind: 'clarify',
            options: [{ label: 'The barrel', question: 'What does “barrel” mean?' }],
          }),
        )
      : route.continue(),
  );
  await openAsk(page);
  await ask(page, 'production');
  await answers(page).getByRole('button', { name: 'The barrel' }).click();
  await expect(titles(page)).toHaveCount(2);
  await expect(titles(page).last()).toBeFocused();
});

test('the questions can be cleared, and nothing of them stays', async ({ page }) => {
  await openAsk(page);
  await ask(page, 'help');
  await expect(titles(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear them now' }).click();
  await expect(answers(page)).toHaveCount(0);
  await expect(field(page)).toBeFocused();
  await expect(page).toHaveURL('/ask');
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  await page.reload();
  await expect(answers(page)).toHaveCount(0);
});

test('the answer is copied with its sources and an address that asks again', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openAsk(page);
  await page.locator('main button[name="q"]').first().click();
  await expect(titles(page)).toHaveCount(1);
  await answers(page).getByRole('button', { name: 'Copy with citation' }).click();
  await expect(answers(page).locator('.answer-next [role="status"]')).toContainText('copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain((await titles(page).textContent()) ?? 'none');
  expect(text).toMatch(/Sources?: /);
  expect(text).toMatch(/http:\/\/localhost:\d+\/ask#q=\S+$/);
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('the form gives the whole page, and Back leads to it again', async ({ page }) => {
    await page.goto('/ask');
    await field(page).fill('What does “barrel” mean?');
    await page.locator('.ask-composer button').click();
    await expect(titles(page)).toHaveCount(1);
    await expect(page).toHaveURL('/ask');
    const title = (await titles(page).textContent()) ?? '';
    // No button that does nothing.
    await expect(page.getByRole('button', { name: 'Change the question' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Copy with citation' })).toBeHidden();

    await answers(page).locator('.answer-next a[href^="/"]').first().click();
    await expect(page).not.toHaveURL(/\/ask/);
    await page.goBack();
    await expect(titles(page)).toHaveText(title);
  });

  test('an example, and the fields of its answer, work as forms', async ({ page }) => {
    await page.goto('/ask');
    await page.locator('main button[name="q"]').first().click();
    await expect(titles(page)).toHaveCount(1);
    await answers(page).getByLabel('Compared with').selectOption('year');
    await answers(page).getByRole('button', { name: 'Ask again' }).click();
    await expect(answers(page).getByLabel('Compared with')).toHaveValue('year');
    await expect(page.locator('.answer-question')).toContainText('How did ');
  });

  test('the start page and the search lead here with the words', async ({ page }) => {
    await page.goto('/');
    await page.locator('#home-question').fill('What does “barrel” mean?');
    await page.locator('#home-question').press('Enter');
    await expect(titles(page)).toHaveCount(1);
    await page.goto('/search?q=what+is+a+barrel');
    await page.getByRole('button', { name: 'Ask it', exact: true }).click();
    await expect(page.locator('.answer-question')).toContainText('what is a barrel');
  });
});

test('a question from another page becomes a conversation', async ({ page }) => {
  await page.goto('/');
  await page.locator('#home-question').fill('What does “barrel” mean?');
  await page.locator('#home-question').press('Enter');
  await expect(titles(page)).toHaveCount(1);
  await islandsAreReady(page);
  await expect(page).toHaveURL(/\/ask#q=What/);
  await ask(page, 'help');
  await expect(titles(page)).toHaveCount(2);
  // Coming with one more question keeps the ones before.
  await page.goto('/search?q=what+is+a+barrel');
  await page.getByRole('button', { name: 'Ask it', exact: true }).click();
  await expect(titles(page)).toHaveCount(3);
});

test('a question typed into the search is offered first among the suggestions', async ({
  page,
}) => {
  await page.goto('/search');
  await page.locator('#search-words').pressSequentially('what is a barrel');
  const options = page.getByRole('option');
  await expect(options.first()).toHaveText('Ask “what is a barrel”Question');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/ask#q=what%20is%20a%20barrel');
  await expect(titles(page)).toHaveCount(1);

  await page.goto('/search');
  await page.locator('#search-words').pressSequentially('barrel');
  await expect(options.first()).toBeVisible();
  await expect(options.first()).not.toContainText('Ask');
});
