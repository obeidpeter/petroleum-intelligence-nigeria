// The conversation on /ask as a reader has it. The answers come from the site itself, except where a
// test needs one that is late, broken or of another form. No wording of an answer stands here.
import AxeBuilder from '@axe-core/playwright';
import type { Page, Route } from '@playwright/test';
import { expect, expectNoSidewaysScrolling, islandsAreReady, test } from './fixtures.ts';

const field = (page: Page) => page.locator('#question');
const answers = (page: Page) => page.locator('main .answer');
const titles = (page: Page) => page.locator('main .answer-title');
/** The title with its status and its first text. It gets the focus. */
const heads = (page: Page) => page.locator('main .answer [role="group"]');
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
  const examples = await page.locator('main button[name="q"]').all();
  const [question = '', another = ''] = await Promise.all(
    examples.map(async (example) => (await example.getAttribute('value')) ?? ''),
  );
  await ask(page, question);
  await expect(titles(page)).toHaveCount(1);
  await expect(answers(page).getByRole('heading', { level: 2 })).toHaveText(
    `Question: ${question}`,
  );
  await expect(heads(page)).toBeFocused();
  await expect(titles(page)).toBeInViewport();
  // The focus reads the answer to a screen reader, so nothing says it a second time.
  await expect(status(page)).toHaveText('');
  await expect(field(page)).toHaveValue('');
  await expect(field(page)).toBeInViewport();
  await expectNoSidewaysScrolling(page);

  // Both have fields, and each form has a name of its own.
  await ask(page, another);
  await expect(titles(page)).toHaveCount(2);
  await expect(heads(page).last()).toBeFocused();
  await expect(answers(page).last()).toBeInViewport();
  await expect(answers(page).getByRole('form')).toHaveCount(2);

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

test('an address that names an earlier question leads to its answer', async ({ page }) => {
  await openAsk(page);
  await page.locator('main button[name="q"]').first().click();
  await expect(titles(page)).toHaveCount(1);
  await ask(page, 'What does “barrel” mean?');
  await expect(titles(page)).toHaveCount(2);
  // Another choice in the first answer puts its question into the address.
  await answers(page).first().getByLabel('Compared with').selectOption('year');
  await expect(answers(page).first().getByLabel('Compared with')).toHaveValue('year');
  await expect(page).toHaveURL(/#q=How/);
  await page.reload();
  await islandsAreReady(page);
  await expect(titles(page)).toHaveCount(2);

  // The search at the top of the page asks here, and Back leads to the answer before.
  await page.evaluate(() => (location.hash = '#q=help'));
  await expect(titles(page)).toHaveCount(3);
  await expect(answers(page).last()).not.toContainText('came with the link');
  await page.goBack();
  await expect(heads(page).first()).toBeFocused();
  await expect(heads(page).first()).toBeInViewport();
  await page.goForward();
  await expect(heads(page).last()).toBeFocused();
  await expect(titles(page)).toHaveCount(3);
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
  const link = answers(page).last().locator('.answer-rows a[href^="/"]').first();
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
  await expect(heads(page).first()).toBeFocused();
  // Whoever is typing keeps the field, and hears that the other answer is there.
  await field(page).fill('thi');
  release();
  await expect(titles(page)).toHaveText(['About the first', 'About the second']);
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('thi');
  await expect(status(page)).toHaveText('Answer: About the first.');
});

test('a slow answer says so, and one that never comes gives the question back', async ({
  page,
}) => {
  await page.route('/api/ask', () => new Promise(() => {}));
  await openAsk(page);
  await page.clock.install();
  await ask(page, 'What is gas?');
  await page.clock.runFor(1000);
  await expect(answers(page)).toContainText('Looking in the records');
  await expect(status(page)).toHaveText('Looking in the records');
  await page.clock.runFor(6000);
  await expect(answers(page)).toContainText('takes longer than usual');
  await expect(status(page)).toContainText('takes longer than usual');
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
  await expect(heads(page)).toBeFocused();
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
  const reason = 'Type a question first.';
  // The line is empty for a moment only, so the page itself notes what it said.
  const said = await status(page).evaluateHandle((line) => {
    const texts = [line.textContent];
    new MutationObserver(() => {
      if (line.textContent !== texts[texts.length - 1]) texts.push(line.textContent);
    }).observe(line, { childList: true, characterData: true, subtree: true });
    return texts;
  });
  // The focus does not move, so the reason is said aloud, and once more when it is still true.
  const texts: string[] = [];
  for (const empty of ['', ' ', '\u200b']) {
    await ask(page, empty);
    await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(field(page)).toBeFocused();
    texts.push('', reason);
    await expect.poll(() => said.jsonValue()).toEqual(texts);
  }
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

test('while another choice is on its way, words say so and the old answer stays', async ({
  page,
}) => {
  await openAsk(page);
  await page.locator('main button[name="q"]').first().click();
  await expect(titles(page)).toHaveCount(1);
  const before = (await titles(page).textContent()) ?? '';
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('/api/ask', async (route) => {
    await held;
    await route.continue();
  });
  await answers(page).getByLabel('Compared with').selectOption('year');
  await expect(answers(page).getByText('Looking in the records')).toBeVisible();
  await expect(status(page)).toHaveText('Looking in the records');
  await expect(titles(page)).toHaveText(before);
  release();
  await expect(titles(page)).not.toHaveText(before);
  await expect(answers(page).getByText('Looking in the records')).toHaveCount(0);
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
  await expect(heads(page).last()).toBeFocused();
});

test('a refusal offers how the question was read, and pressing that asks it', async ({ page }) => {
  await openAsk(page);
  // The site reads the figure and the month, and cannot place "how many days". So it shows no
  // figure, and asks back with the question that it can answer.
  await ask(page, 'June 2026 jet fuel stock, how many days?');
  await expect(titles(page)).toHaveCount(1);
  await expect(titles(page)).not.toContainText(/\d/);
  await expect(answers(page).getByText(/^Did you mean: /)).toBeVisible();
  const offer = answers(page).getByRole('button', { name: /^What .+ in June 2026\?$/ });
  await expect(offer).toHaveCount(1);
  await offer.click();
  await expect(titles(page)).toHaveCount(2);
  await expect(titles(page).last()).toContainText(/June 2026: \d/);
  await expect(heads(page).last()).toBeFocused();
});

test('the questions can be cleared, and nothing of them stays', async ({ page, context }) => {
  /** What every page of the site can read, also in another tab and after the browser was closed. */
  const lasting = async () => {
    const [stored, cookies] = await page.evaluate(() => [
      JSON.stringify(localStorage),
      document.cookie,
    ]);
    const other = await context.newPage();
    await openAsk(other);
    const turns = await answers(other).count();
    await other.close();
    return { turns, isKept: /unmistakable/.test(`${stored} ${cookies}`) };
  };
  await openAsk(page);
  await ask(page, 'help unmistakable');
  await expect(titles(page)).toHaveCount(1);
  expect(await lasting()).toEqual({ turns: 0, isKept: false });
  await page.getByRole('button', { name: 'Clear them from this page' }).click();
  await expect(answers(page)).toHaveCount(0);
  await expect(field(page)).toBeFocused();
  await expect(page).toHaveURL('/ask');
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  expect(await lasting()).toEqual({ turns: 0, isKept: false });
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
  await expect(answers(page).locator('.answer-side [role="status"]')).toContainText('copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain((await titles(page).textContent()) ?? 'none');
  expect(text).toMatch(/Sources?: /);
  expect(text).toMatch(/http:\/\/localhost:\d+\/ask#q=\S+$/);
});

// ---------- Questions from links ----------

test('a link says that the question came with it, and signs that nobody sees are taken out', async ({
  page,
}) => {
  await openAsk(page, `/ask#q=${encodeURIComponent('What is a barrel? \u202e')}`);
  await expect(titles(page)).toHaveCount(1);
  await expect(page.locator('.answer-question')).toHaveText('Question: What is a barrel?');
  await expect(answers(page)).toContainText('This question came with the link you opened.');
  await ask(page, 'help');
  await expect(titles(page)).toHaveCount(2);
  await expect(answers(page).last()).not.toContainText('came with the link');
});

test('a question from a link that is too long is not sent, not shown and not kept', async ({
  page,
}) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/ask')) sent.push(request.url());
  });
  const long = `/ask#q=${'why%20'.repeat(500)}`;
  await openAsk(page, long);
  await expect(page.locator('.ask-composer')).toContainText('too long');
  await expect(status(page)).toContainText('too long');
  await field(page).fill('gas');
  await page.evaluate((hash) => (location.hash = hash), long.replace('/ask', ''));
  await expect(page.locator('.ask-composer')).toContainText('too long');
  await expect(answers(page)).toHaveCount(0);
  await expect(field(page)).toHaveValue('gas');
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  expect(sent).toEqual([]);
});

// ---------- What is kept ----------

test('a question that the site refused is not sent again on the next visit', async ({
  page,
  pageErrors,
}) => {
  let count = 0;
  await page.route('/api/ask', (route) => {
    count++;
    return route.fulfill({ status: 400, json: { error: 'Not a question.' } });
  });
  await openAsk(page);
  await ask(page, 'anything');
  await expect(answers(page).getByRole('alert')).toContainText('Not a question.');
  await page.reload();
  await islandsAreReady(page);
  await expect(answers(page)).toContainText('Not a question.');
  await expect(answers(page)).not.toContainText('You left');
  // It is no news.
  await expect(answers(page).getByRole('alert')).toHaveCount(0);
  expect(count).toBe(1);
  pageErrors.splice(0);
});

test('a question whose answer the reader did not wait for is asked again on the way back', async ({
  page,
}) => {
  let count = 0;
  await page.route('/api/ask', async (route) => {
    count++;
    if (count > 1) await route.fulfill(reply('It came'));
  });
  await openAsk(page);
  await ask(page, 'What is gas?');
  await expect(answers(page)).toContainText('Looking in the records');
  await page.goto('/glossary');
  await openAsk(page);
  await expect(titles(page)).toHaveText(['It came']);
  await expect(answers(page)).toHaveCount(1);
  expect(count).toBe(2);
});

test('a conversation of an earlier day, in an older form, is shown with its day', async ({
  page,
}) => {
  await page.goto('/glossary');
  await page.evaluate(() => {
    const old = {
      question: 'How much?',
      day: '2020-02-03',
      answer: {
        kind: 'forecast',
        title: 'An old answer',
        blocks: [{ type: 'gauge', label: 'Old part', words: 'In an old form' }],
      },
    };
    const turns = [old, { question: 7 }, 'nonsense', { question: 'And then?', day: 5 }];
    sessionStorage.setItem('conversation', JSON.stringify({ turns, y: 0 }));
  });
  await page.route('/api/ask', (route) => route.fulfill(reply(`New: ${asked(route)}`)));
  await openAsk(page);
  await expect(answers(page)).toHaveCount(1);
  await expect(titles(page).first()).toHaveText('An old answer');
  await expect(answers(page).first()).toContainText('In an old form');
  await expect(answers(page).first()).toContainText('This answer is from 3 February 2020.');
  await answers(page).first().getByRole('button', { name: 'Ask again' }).click();
  await expect(titles(page).first()).toHaveText('New: How much?');
  await expect(answers(page).first()).not.toContainText('This answer is from');
});

// ---------- Keyboard, small screens and paper ----------

test('one press leads from an answer to the field for the next question', async ({ page }) => {
  await openAsk(page);
  await ask(page, 'What does “barrel” mean?');
  await expect(heads(page)).toBeFocused();
  await page.keyboard.press('Tab');
  const link = answers(page).getByRole('link', { name: 'To the field for the next question' });
  await expect(link).toBeFocused();
  expect((await link.boundingBox())?.height).toBeGreaterThan(20);
  await page.keyboard.press('Enter');
  await expect(field(page)).toBeFocused();
  await expect(page).toHaveURL(/#q=What/);
});

test('when a question sent by a button fails, the focus goes to “Try again”', async ({
  page,
  pageErrors,
}) => {
  await openAsk(page);
  await page.route('/api/ask', (route) => route.abort('internetdisconnected'));
  await page.locator('main button[name="q"]').first().click();
  const again = answers(page).getByRole('button', { name: 'Try again' });
  await expect(again).toBeFocused();
  await again.click();
  await expect(again).toBeFocused();
  pageErrors.splice(0);
});

test('the field stays where it is when the keyboard of a phone makes the window low', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await openAsk(page);
  await page.locator('main button[name="q"]').first().click();
  await expect(titles(page)).toHaveCount(1);
  await field(page).focus();
  for (const height of [400, 340]) {
    await page.setViewportSize({ width: 390, height });
    await expect(field(page)).toBeInViewport({ ratio: 1 });
    await expect(answers(page)).toBeInViewport();
  }
  // Without the focus it makes room on such a low screen.
  await field(page).blur();
  await expect(field(page)).not.toBeInViewport();
});

test('no word and no field is too wide for a small phone', async ({ page }) => {
  await openAsk(page);
  await page.locator('main button[name="q"]').first().click();
  await expect(titles(page)).toHaveCount(1);
  for (const [width, long] of [
    [320, 40],
    [390, 420],
  ] as const) {
    await page.setViewportSize({ width, height: 740 });
    await ask(page, 'x'.repeat(long));
    await expect(field(page)).toHaveValue('');
    await expect(page.locator('main [aria-busy="true"], main .message-waiting')).toHaveCount(0);
    await expectNoSidewaysScrolling(page);
    // As wide as the longest month and the longest comparison.
    const cut = await answers(page)
      .first()
      .locator('select:not([name="measure"])')
      .evaluateAll(
        (selects) =>
          selects.filter((select) => {
            const whole = select.cloneNode(true) as HTMLSelectElement;
            whole.setAttribute('class', `${select.className} sr`);
            select.after(whole);
            whole.style.width = 'max-content';
            const isCut = select.clientWidth < whole.scrollWidth;
            whole.remove();
            return isCut;
          }).length,
      );
    expect(cut, `at ${width} px`).toBe(0);
  }
});

test('paper shows what is folded on the screen', async ({ page }) => {
  await openAsk(page);
  await page.locator('main button[name="q"]').first().click();
  await expect(titles(page)).toHaveCount(1);
  const open = answers(page).locator('details[open]');
  await expect(open).toHaveCount(0);
  await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
  await expect(answers(page).locator('details:not([open])')).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect(answers(page).locator('.answer-citation')).toBeVisible();
  for (const label of await answers(page).locator('summary').all())
    await expect(label).toBeHidden();
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await expect(open).toHaveCount(0);
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });

  test('the form gives the whole page, and Back leads to it again', async ({ page }) => {
    // Only a script can read the part of the address behind the "#".
    await page.goto('/ask#q=gas');
    await expect(page.getByText('A link that holds a question needs JavaScript.')).toBeVisible();
    await field(page).fill('What does “barrel” mean?');
    await page.locator('.ask-composer button').click();
    await expect(titles(page)).toHaveCount(1);
    await expect(page).toHaveURL('/ask');
    const title = (await titles(page).textContent()) ?? '';
    // No button that does nothing.
    await expect(page.getByRole('button', { name: 'Change the question' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Copy with citation' })).toBeHidden();

    await answers(page).locator('.answer-rows a[href^="/"]').first().click();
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
  const looked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/find')) looked.push(decodeURIComponent(request.url()));
  });
  await page.goto('/search');
  await page.locator('#search-words').pressSequentially('what is a barrel');
  const options = page.getByRole('option');
  await expect(options.first()).toHaveText('Ask “what is a barrel”Question');
  // A question stands in no address, so the words are not looked up.
  expect(looked.filter((address) => address.includes('barrel'))).toEqual([]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/ask#q=what%20is%20a%20barrel');
  await expect(titles(page)).toHaveCount(1);

  await page.goto('/search');
  await page.locator('#search-words').pressSequentially('barrel');
  await expect(options.first()).toBeVisible();
  await expect(options.first()).not.toContainText('Ask');
});
