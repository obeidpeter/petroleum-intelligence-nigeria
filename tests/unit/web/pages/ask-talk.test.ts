// The conversation without a browser: which answer goes where, whatever comes back and when.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReadAnswer } from '../../../../src/web/components/answer/read.ts';
import { Talk, type Outcome, type Turn } from '../../../../src/web/pages/ask/talk.ts';

const today = '2026-07-01';
const answer = (title: string): ReadAnswer => ({
  kind: 'answer',
  title,
  interpretation: '',
  blocks: [],
  citations: [],
  links: [],
  options: [],
});

function start() {
  const requests: {
    question: string;
    signal: AbortSignal;
    slow: () => void;
    end: (outcome: Outcome) => Promise<void>;
  }[] = [];
  const heard: Turn[] = [];
  let slow = 0;
  const talk = new Talk({
    today,
    send: (question, signal, slow) =>
      new Promise((resolve) => {
        requests.push({
          question,
          signal,
          slow,
          end: async (outcome) => {
            resolve(outcome);
            await new Promise(setImmediate);
          },
        });
      }),
    onChange: () => undefined,
    onSlow: () => (slow += 1),
    onOutcome: (turn) => heard.push(turn),
  });
  const request = (index: number) => requests[index] ?? assert.fail(`no request ${index}`);
  const titles = () => talk.turns.map((turn) => turn.answer?.title);
  return { talk, requests, request, heard, titles, slow: () => slow };
}

test('each answer stands under its own question, also when the second comes first', async () => {
  const { talk, request, heard, titles } = start();
  talk.ask('one');
  talk.ask('two');
  assert.deepEqual(
    talk.turns.map(({ question, isWaiting }) => [question, isWaiting]),
    [
      ['one', true],
      ['two', true],
    ],
  );
  await request(1).end({ answer: answer('Two') });
  assert.deepEqual(titles(), [undefined, 'Two']);
  await request(0).end({ answer: answer('One') });
  assert.deepEqual(titles(), ['One', 'Two']);
  assert.deepEqual(
    heard.map(({ question }) => question),
    ['two', 'one'],
  );
  assert.ok(talk.turns.every((turn) => !turn.isWaiting && turn.day === today));
});

test('a question is found where it was answered last, also after a later one', async () => {
  const { talk, request } = start();
  const ids = ['one', 'two', 'one'].map((question) => talk.ask(question)?.id);
  await request(1).end({ answer: answer('Two') });
  assert.equal(talk.latest('one')?.id, ids[2]);
  assert.equal(talk.latest('two')?.answer?.title, 'Two');
  assert.equal(talk.latest('three'), undefined);
  // Another choice in an answer gives it another question.
  talk.change(ids[1] ?? -1, { question: 'two in May' });
  assert.equal(talk.latest('two in May'), undefined);
  await request(3).end({ answer: answer('May') });
  assert.equal(talk.latest('two in May')?.id, ids[1]);
  assert.equal(talk.latest('two'), undefined);
});

test('a question that is sent twice while it waits is asked once', async () => {
  const { talk, request, requests, titles } = start();
  const first = talk.ask('one');
  assert.equal(talk.ask('one')?.id, first?.id);
  assert.equal(requests.length, 1);
  await request(0).end({ answer: answer('One') });
  // Afterwards it can be asked again.
  talk.ask('one');
  await request(1).end({ answer: answer('Again') });
  assert.deepEqual(titles(), ['One', 'Again']);
});

test('a question that failed is kept, and trying again uses the same place', async () => {
  const { talk, request, heard, titles, slow } = start();
  const { id = -1 } = talk.ask('one') ?? {};
  request(0).slow();
  assert.deepEqual([talk.turns[0]?.isSlow, slow()], [true, 1]);
  await request(0).end({ problem: 'offline' });
  const [failed] = talk.turns;
  assert.deepEqual(failed?.failure, { problem: 'offline' });
  assert.deepEqual([failed.isWaiting, failed.isSlow], [false, false]);
  assert.equal(heard.length, 1);

  talk.retry(id);
  assert.equal(talk.turns[0]?.failure, undefined);
  await request(1).end({ answer: answer('One') });
  assert.deepEqual(titles(), ['One']);
  // Sending it once more by hand does the same.
  talk.ask('two');
  await request(2).end({ reason: 'Too long' });
  talk.ask('two');
  await request(3).end({ answer: answer('Two') });
  assert.deepEqual(titles(), ['One', 'Two']);
});

test('a change asks in the place of an answer, which stays until the new one comes', async () => {
  const { talk, request, titles } = start();
  const { id = -1 } = talk.ask('one') ?? {};
  await request(0).end({ answer: answer('One') });
  const reading = { measure: 'a', month: '2025-01', against: '' };
  talk.change(id, { question: 'changed', reading });
  assert.deepEqual([talk.turns[0]?.question, titles()], ['one', ['One']]);

  // The newest choice counts, and the request before it ends.
  talk.change(id, { question: 'changed twice', reading: { ...reading, against: 'year' } });
  assert.equal(request(1).signal.aborted, true);
  await request(1).end({ answer: answer('Late') });
  assert.deepEqual(titles(), ['One']);
  await request(2).end({ answer: answer('New') });
  const [turn] = talk.turns;
  assert.deepEqual([turn?.question, titles()], ['changed twice', ['New']]);
  assert.deepEqual(turn?.reading, { ...reading, against: 'year' });
});

test('a change that fails leaves the old answer with its question, and can be tried again', async () => {
  const { talk, request, titles } = start();
  const { id = -1 } = talk.ask('one') ?? {};
  await request(0).end({ answer: answer('One') });
  talk.change(id, { question: 'changed' });
  await request(1).end({ problem: 'late' });
  assert.deepEqual([talk.turns[0]?.question, titles()], ['one', ['One']]);
  assert.deepEqual(talk.turns[0]?.failure, { problem: 'late' });
  talk.retry(id);
  assert.equal(request(2).question, 'changed');
});

test('what is kept comes back in its order, and a question without an answer says so', async () => {
  const before = start();
  before.talk.ask('one');
  await before.request(0).end({ answer: answer('One') });
  before.talk.ask('two');
  before.talk.stop();
  assert.equal(before.request(1).signal.aborted, true);
  await before.request(1).end({ answer: answer('Late') });
  assert.equal(before.heard.length, 1);

  const after = start();
  after.talk.restore(JSON.parse(JSON.stringify(before.talk.kept())) as Turn[]);
  assert.deepEqual(after.titles(), ['One', undefined]);
  assert.deepEqual(after.talk.turns[1]?.failure, { problem: 'left' });
  // Numbers go on, so that no two places on the page have the same id.
  after.talk.ask('three');
  const ids = after.talk.turns.map(({ id }) => id);
  assert.equal(new Set(ids).size, 3);
});

test('what went wrong is kept with its question, and is not news on the next visit', async () => {
  const before = start();
  before.talk.ask('one', { cameWithLink: true });
  await before.request(0).end({ reason: 'Not read' });
  before.talk.ask('two');
  await before.request(1).end({ problem: 'offline' });
  const after = start();
  after.talk.restore(JSON.parse(JSON.stringify(before.talk.kept())) as Turn[]);
  assert.deepEqual(
    after.talk.turns.map(({ failure, isKept, cameWithLink }) => [failure, isKept, cameWithLink]),
    [
      [{ reason: 'Not read' }, true, true],
      [{ problem: 'offline' }, true, undefined],
    ],
  );
  // Another try is news again.
  after.talk.retry(after.talk.turns[1]?.id ?? -1);
  await after.request(0).end({ problem: 'late' });
  assert.deepEqual(
    [after.talk.turns[1]?.failure, after.talk.turns[1]?.isKept],
    [{ problem: 'late' }, false],
  );
});

test('clearing ends every request and leaves nothing', async () => {
  const { talk, request, heard } = start();
  talk.ask('one');
  talk.clear();
  assert.equal(request(0).signal.aborted, true);
  await request(0).end({ answer: answer('One') });
  assert.deepEqual([talk.turns, talk.kept(), heard], [[], [], []]);
});
