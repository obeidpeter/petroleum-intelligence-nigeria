// The list of names in tests/fixtures/names.ts, read with the real content of data/.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../../src/assistant/index.ts';
import type { AskResponse, Tagger } from '../../../../src/assistant/contract.ts';
import { otherCountries, regions } from '../../../../src/assistant/lexicon/places.ts';
import { townsOf } from '../../../../src/assistant/lexicon/towns.ts';
import { readQuestion } from '../../../../src/assistant/normalise/index.ts';
import { contextFor, readAndTag } from '../../../../src/assistant/pipeline.ts';
import taggerFolders from '../../../../src/assistant/taggers/index.gen.ts';
import { tag } from '../../../../src/assistant/taggers/resolve.ts';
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

const taggers: Readonly<Record<string, Tagger>> = taggerFolders;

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

  const frames: ((name: string) => string)[] = [
    (name) => `${name} in June 2026`,
    (name) => `What was the ${name} for June 2026?`,
    (name) => `daily average ${name} June 2026`,
    (name) => `${name} in barrels a day, June 2026`,
    (name) => `month on month change in ${name} June 2026`,
    (name) => `highest ${name} until June 2026`,
  ];
  const { entities, places, ...others } = taggers;
  assert.ok(entities && places);
  /** What the taggers of figures, time and calculations find, with and without those of names. */
  const read = (text: string, own: readonly Tagger[]) =>
    tag(readQuestion(text, realContext.lexicon), own, realContext)
      .filter(({ type }) => type !== 'entity' && type !== 'place')
      .map(({ type, surface }) => `${type}: ${surface}`);
  for (const { words } of realContext.lexicon.entries('measure'))
    for (const frame of frames) {
      const text = frame(words.join(' '));
      const found = read(text, Object.values(taggers));
      assert.deepEqual(found, read(text, Object.values(others)), text);
      assert.ok(found.some((span) => span.startsWith('measure: ')) && found.length > 1, text);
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
  // "For oil and condensate" names a second figure, which the reply shows next to the first.
  for (const name of names)
    if (tagged(name, 'measure', realContext).some(({ surface }) => surface === name))
      names.delete(name);
  assert.ok(names.size > 500);
  /** JODI and the Central Bank publish the same figure, so the reply compares them with NUPRC. */
  const isComparison = ({ query }: AskResponse) =>
    query.entities.includes('guide/methods-comparison');
  const answered = [...names]
    .map((name) => `crude oil production in June 2026 for ${name}`)
    .filter((question) => {
      const response = answer(data, question, { now: today });
      // "For the gas flaring report" names a second figure too.
      const isBeside = response.query.measures.includes('gas-flared');
      return response.kind === 'answer' && !isComparison(response) && !isBeside;
    });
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
  // The first question to a new worker waits for this, and it prepares a part itself. Generous,
  // because machines differ. docs/assistant.md has measured times.
  const times = Array.from({ length: 10 }, () => {
    const start = process.cpuUsage();
    const context = contextFor({ ...realContext.data }, today);
    readAndTag('Is the Port Harcourt refinery in Rivers working?', context);
    const { user, system } = process.cpuUsage(start);
    return (user + system) / 1000;
  });
  assert.ok(Math.min(...times) < 60, `${times.map(Math.round).join(', ')} ms`);
});
