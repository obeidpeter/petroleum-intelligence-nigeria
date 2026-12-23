// The list of names in tests/fixtures/names.ts, read with the real content of data/.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../../src/assistant/index.ts';
import { otherCountries, regions } from '../../../../src/assistant/lexicon/places.ts';
import { townsOf } from '../../../../src/assistant/lexicon/towns.ts';
import { contextFor, readAndTag } from '../../../../src/assistant/pipeline.ts';
import { spansOf } from '../../../../src/assistant/taggers/span.ts';
import { realContext, tagged, today } from '../../../fixtures/assistant.ts';
import { hardNames, plainNames } from '../../../fixtures/names.ts';
import { mistakesIn, readingOf } from '../../../fixtures/reading.ts';

const linesOf = (list: string) =>
  list
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [question = '', expected = ''] = line.split(' -> ');
      return { question, expected };
    });

const plain = linesOf(plainNames);
const hard = linesOf(hardNames);

test('the list is long, and at least half of it is hard', () => {
  assert.ok(plain.length + hard.length >= 300);
  assert.ok(hard.length >= plain.length);
  const questions = [...plain, ...hard].map(({ question }) => question.toLowerCase());
  assert.equal(new Set(questions).size, questions.length, 'a question is listed twice');
});

for (const [name, lines] of [
  ['the names that people use every day are read', plain],
  ['the names that are easily misread are read as well', hard],
] as const)
  test(name, () => {
    const wrong = lines.flatMap(({ question, expected }) => {
      const mistakes = mistakesIn(question, expected);
      return mistakes.length
        ? [`${question}\n    ${mistakes.join(', ')}\n    read as: ${readingOf(question).join(' ')}`]
        : [];
    });
    assert.equal(wrong.length, 0, `${wrong.length} of ${lines.length}:\n${wrong.join('\n')}`);
  });

test('a name never takes a word away from a question about a figure', () => {
  // "Daily average", "barrels a day" and "month on month" are terms as well, and more follow.
  const terms = realContext.data.glossary.map(({ term }) => term.toLowerCase());
  for (const term of ['daily average', 'barrels a day', 'month on month'])
    assert.ok(
      terms.some((name) => name.startsWith(term)),
      term,
    );

  const frames: [text: (name: string) => string, operation?: string][] = [
    [(name) => `${name} in June 2026`],
    [(name) => `What was the ${name} for June 2026?`],
    [(name) => `daily average ${name} June 2026`, 'average'],
    [(name) => `${name} in barrels a day, June 2026`],
    [(name) => `month on month change in ${name} June 2026`, 'change'],
    [(name) => `highest ${name} until June 2026`, 'highest'],
  ];
  for (const { id, words } of realContext.lexicon.entries('measure'))
    for (const [frame, operation] of frames) {
      const text = frame(words.join(' '));
      const question = readAndTag(text, realContext);
      const measures = spansOf(question, 'measure').flatMap(({ value }) => value.ids);
      assert.ok(measures.includes(id), `${id}: ${text}`);
      assert.ok(
        spansOf(question, 'period').some(({ surface }) => /June 2026$/.test(surface)),
        text,
      );
      if (operation)
        assert.ok(
          spansOf(question, 'operation').some(({ surface }) => surface.endsWith(operation)),
          text,
        );
    }
});

test('no figure for the whole country is given when a name is in the question', () => {
  const { data, lexicon } = realContext;
  const kinds = ['asset', 'body', 'block', 'layer', 'route', 'guide', 'event', 'state'] as const;
  const names = new Set([
    ...kinds.flatMap((kind) => lexicon.entries(kind).map(({ words }) => words.join(' '))),
    ...[...townsOf(data).values()].flatMap(({ names: own }) => own.map((words) => words.join(' '))),
    ...regions.flatMap(({ names: own }) => own),
    ...Object.entries(otherCountries).flatMap(([id, own]) => [id.replaceAll('-', ' '), ...own]),
  ]);
  assert.ok(names.size > 500);
  const answered = [...names]
    .map((name) => `crude oil production in June 2026 for ${name}`)
    .filter((question) => answer(data, question, { now: today }).kind === 'answer');
  assert.deepEqual(answered, []);
});

test('several records that fit are all reported, and another word can settle it', () => {
  const assets = (text: string) =>
    tagged(text, 'entity', realContext)
      .filter(({ value }) => value.kind === 'asset')
      .map(({ value, surface }) => [surface, value.ids]);
  const depots = realContext.data.assets.filter(
    ({ id, layer }) => layer === 'depot' && id.startsWith('rainoil'),
  );
  assert.ok(depots.length > 1);
  assert.deepEqual(
    assets('Where is the Rainoil depot?').map(([, ids]) => ids?.length),
    [depots.length],
  );
  const [oghara] = assets('Which Rainoil depot is in Oghara?');
  assert.deepEqual(oghara?.[1], ['rainoil-oghara-depot']);
});

test('getting the names of the site ready is fast', () => {
  // The first question to a new worker waits for this, and it prepares a part itself.
  const times = Array.from({ length: 10 }, () => {
    const start = process.cpuUsage();
    const context = contextFor({ ...realContext.data }, today);
    readAndTag('Is the Port Harcourt refinery in Rivers working?', context);
    const { user, system } = process.cpuUsage(start);
    return (user + system) / 1000;
  });
  assert.ok(Math.min(...times) < 40, `${times.map(Math.round).join(', ')} ms`);
});
