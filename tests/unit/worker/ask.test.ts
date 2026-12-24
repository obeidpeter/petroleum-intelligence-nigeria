import assert from 'node:assert/strict';
import test from 'node:test';
import type { AskResponse } from '../../../src/assistant/contract.ts';
import type { SiteData } from '../../../src/shared/types.ts';
import { prepare } from '../../../src/worker/assistant.ts';
import { makeWorker, pages } from '../../fixtures/worker.ts';

const worker = makeWorker();
const send = (body: BodyInit | null, headers: Record<string, string> = {}, asked = worker) =>
  asked.fetch(
    new Request('https://site.example/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body,
      ...({ duplex: 'half' } as object), // Node needs this for a stream.
    }),
  );
const refusal = async (response: Response) => {
  assert.equal(response.headers.get('content-type'), 'application/json');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return `${response.status} ${((await response.json()) as { error: string }).error}`;
};
const question = '{"question":"What does oil mean?"}';
const tooLong = /This question is too long.* 420 characters at most.* fewer words/;

/** A body that arrives in parts without an end, and notes how much of it was read. */
function endless(part: string) {
  const state = { read: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>(
    {
      pull(controller) {
        state.read += part.length;
        controller.enqueue(new TextEncoder().encode(part));
      },
      cancel() {
        state.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return { state, stream };
}

test('JSON is accepted however its media type is written', async () => {
  for (const type of [
    'application/json',
    'Application/JSON',
    'application/json; charset=utf-8',
    'application/json ;charset="UTF-8"; x=y',
  ])
    assert.equal((await send(question, { 'content-type': type })).status, 200, type);
});

test('other media types are refused, even when they mention JSON', async () => {
  for (const type of [
    '',
    'text/plain',
    'text/plain; note=application/json',
    'application/jsonp',
    'application/json-seq',
    'application/problem+json',
    'xapplication/json',
    'application/json, text/plain',
    'application /json',
  ])
    assert.match(
      await refusal(await send(question, { 'content-type': type })),
      /^415 .*JSON/,
      type,
    );
});

test('a body that says it is too large is refused before it is read', async () => {
  const { state, stream } = endless('x');
  const response = await send(stream, { 'content-length': '3001' });
  const answer = await refusal(response);
  assert.match(answer, /^413 /);
  assert.match(answer, tooLong);
  assert.equal(state.read, 0);
});

test('a missing or wrong length does not let a large body in', async () => {
  for (const headers of [{}, { 'content-length': '10' }, { 'content-length': 'ten' }]) {
    const { state, stream } = endless('x'.repeat(1000));
    assert.match(await refusal(await send(stream, headers)), /^413 /);
    assert.equal(state.read, 4000);
    assert.equal(state.cancelled, true);
  }
});

test('the limit counts bytes and not characters', async () => {
  const pad = (body: string, bytes: number) => body + ' '.repeat(bytes - Buffer.byteLength(body));
  assert.equal((await send(pad(question, 3000))).status, 200);
  assert.equal((await send(pad(question, 3001))).status, 413);
  assert.equal((await send(`{"question":"${'₦'.repeat(1000)}"}`)).status, 413);
});

test('a character split between two parts of the body is read whole', async () => {
  const bytes = new TextEncoder().encode('{"question":"Define ₦"}');
  const stream = new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  assert.equal((await send(stream)).status, 200);
});

test('each kind of unusable input gets its own reason', async () => {
  const cases: [body: BodyInit | null, reason: RegExp][] = [
    [null, /^400 The request is empty/],
    ['', /^400 The request is empty/],
    [' \n', /^400 The request is empty/],
    ['{oil}', /^400 .*not valid JSON/],
    ['{"question":', /^400 .*not valid JSON/],
    [Uint8Array.of(0x22, 0xff, 0x22), /^400 .*UTF-8/],
    ['null', /^400 .*must be a JSON object/],
    ['[]', /^400 .*must be a JSON object/],
    ['"oil"', /^400 .*must be a JSON object/],
    ['7', /^400 .*must be a JSON object/],
    ['{}', /^400 Enter one question/],
    ['{"question":7}', /^400 Enter one question/],
    ['{"question":"  "}', /^400 Enter one question/],
  ];
  for (const [body, reason] of cases) assert.match(await refusal(await send(body)), reason);
});

test('two questions in one request are refused, and neither gets an answer', async () => {
  const two = ['What does oil mean?', 'What does gas mean?'];
  assert.match(await refusal(await send(JSON.stringify({ question: two }))), /^400 .*one question/);
  const list = JSON.stringify(two.map((item) => ({ question: item })));
  assert.match(await refusal(await send(list)), /^400 .*must be a JSON object/);
});

test('a question that is too long is refused whole and never cut', async () => {
  // Up to the limit it would be a question with an answer.
  const whole =
    'What was oil and condensate in February 2025?'.padEnd(420) + ' And by Shell alone?';
  for (const text of [whole, 'x'.repeat(421), 'x'.repeat(2900)]) {
    const answer = await refusal(await send(JSON.stringify({ question: text })));
    assert.match(answer, /^400 /);
    assert.match(answer, tooLong);
  }
});

test('the longest question fits, even when every character is escaped', async () => {
  for (const character of ['x', '₦', '\\u20a6'])
    assert.equal((await send(`{"question":"${character.repeat(420)}"}`)).status, 200, character);
});

test('a broken connection is not reported as a server error', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const stream = new ReadableStream({
    start: (controller) => controller.error(new Error('gone')),
  });
  assert.match(await refusal(await send(stream)), /^400 /);
  assert.equal(log.mock.callCount(), 0);
});

const ask = async (text: string, now: string, others: object = {}, headers = {}) => {
  const asked = makeWorker({ now: () => new Date(now) });
  const response = await send(JSON.stringify({ question: text, ...others }), headers, asked);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return (await response.json()) as AskResponse;
};

test('the day of an answer is the one in Lagos, as on the pages', async () => {
  const lastMonth = 'What was oil and condensate last month?';
  for (const [moment, month, value] of [
    ['2025-02-28T22:59:59Z', '2025-01', 1000],
    ['2025-02-28T23:00:00Z', '2025-02', 1100],
  ] as const) {
    const { kind, query, blocks } = await ask(lastMonth, moment);
    assert.equal(kind, 'answer');
    assert.deepEqual([query.measures, query.periods], [['combined'], [month]]);
    const stat = blocks.find((block) => block.type === 'stat');
    assert.deepEqual([stat?.value, stat?.unit, stat?.period], [value, 'kb/d', month]);
  }
});

test('nothing in a request chooses the day or who may ask', async () => {
  const day = '2025-04-02T10:00:00Z';
  const headers = { 'x-today': '2025-02-01', 'x-role': 'reviewer' };
  for (const text of ['What was oil and condensate last month?', 'Show the restricted records'])
    assert.deepEqual(
      await ask(text, day, { now: '2025-02-01', role: 'reviewer' }, headers),
      await ask(text, day),
    );
});

/** A worker whose page asks the assistant what the form says, as /ask does. */
const asking = (changes: Parameters<typeof makeWorker>[0] = {}) =>
  makeWorker({
    ...changes,
    pages: {
      ...pages,
      renderPage: (_url, _data, _now, { form, ask: answerTo }) => ({
        kind: 'page',
        html: () => JSON.stringify(answerTo?.(form?.get('q') ?? '')),
      }),
    },
  });
const sendForm = (asked: ReturnType<typeof makeWorker>, q: string) =>
  asked.fetch(
    new Request('https://site.example/form', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'text/html' },
      body: new URLSearchParams({ q }).toString(),
    }),
  );

test('no question is logged, neither with an answer nor when the assistant fails', async (t) => {
  const lines: unknown[][] = [];
  for (const name of ['error', 'warn', 'log', 'info', 'debug'] as const)
    t.mock.method(console, name, (...line: unknown[]) => void lines.push(line));
  for (const text of ['What was oil in Private Village?', 'Private words', '???']) {
    await send(JSON.stringify({ question: text }));
    const { kind } = JSON.parse(await (await sendForm(asking(), text)).text()) as AskResponse;
    assert.ok(kind);
  }
  assert.deepEqual(lines, []);

  const secret = 'private oil production';
  const data = new Proxy({} as SiteData, {
    get() {
      throw new TypeError(`Cannot read ${secret}\n    at ${secret} (private:1:1)`);
    },
  });
  // The worker goes on without the assistant, because the pages do not need it.
  prepare(data, '2026-12-23');
  assert.deepEqual(lines, []);
  const failing = makeWorker({ data });
  const response = await send(JSON.stringify({ question: secret }), {}, failing);
  assert.equal(response.status, 200);
  const { kind, title, interpretation } = (await response.json()) as AskResponse;
  assert.equal(kind, 'not_covered');
  assert.match(`${title}. ${interpretation}`, /could not be answered.* went wrong on this site/);
  assert.equal(lines.length, 1);
  const line = String(lines[0]);
  assert.doesNotMatch(line, /\n|private|oil/);
  const { route, error, places } = JSON.parse(line) as Record<string, unknown>;
  assert.deepEqual([route, error], ['/api/ask', 'TypeError']);
  assert.match(String(places), /^\S.* \d+:\d+/);

  // The page with the form asks the assistant in the same way.
  const page = await sendForm(asking({ data }), secret);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /not_covered/);
  assert.equal(lines.length, 2);
  assert.doesNotMatch(String(lines[1]), /\n|private|oil/);
  assert.equal((JSON.parse(String(lines[1])) as { route: string }).route, '/form');
});
