import assert from 'node:assert/strict';
import test from 'node:test';
import type { Entry } from '../../../src/assistant/contract.ts';
import { listBodies } from '../../../src/assistant/lexicon/bodies.ts';
import { buildLexicon } from '../../../src/assistant/lexicon/index.ts';
import { readName } from '../../../src/assistant/lexicon/names.ts';
import { rootOf } from '../../../src/assistant/lexicon/roots.ts';
import {
  closestWords,
  distanceWithin,
  Vocabulary,
} from '../../../src/assistant/lexicon/spelling.ts';
import { readQuestion } from '../../../src/assistant/normalise/index.ts';
import { applySynonyms } from '../../../src/assistant/normalise/synonyms.ts';
import { tokenise } from '../../../src/assistant/normalise/tokenise.ts';
import { allKinds, recordsOf } from '../../../src/shared/kinds.ts';
import { listMeasures } from '../../../src/shared/measures.ts';
import type { Entity, SiteData } from '../../../src/shared/types.ts';
import { largeContext, largeData, realContext } from '../../fixtures/assistant.ts';

const { lexicon } = largeContext;

const find = (text: string, kinds: Entry['kind'][], own = lexicon) => {
  const question = readQuestion(text, own);
  return own.find(question, kinds).map(({ start, end, entries }) => ({
    words: question.tokens
      .slice(start, end)
      .map((token) => token.text)
      .join(' '),
    ids: entries.map((entry) => entry.id),
  }));
};

const [firstSource] = largeData.sources as [Entity.Source, ...Entity.Source[]];
const [firstTerm] = largeData.glossary as [Entity.Term, ...Entity.Term[]];
const [firstAsset] = largeData.assets as [Entity.Asset, ...Entity.Asset[]];

const withData = (changes: Partial<SiteData>, words: string[] = []) => {
  const data = { ...largeData, ...changes };
  return buildLexicon(data, listMeasures(data), words);
};

test('every name of every kind of record is found by its words', () => {
  // The kinds come from one list, so a new kind of content is known here without another change.
  for (const [kind] of allKinds) {
    const records = recordsOf(largeData, kind);
    assert.ok(records.length, `the made-up data has no ${kind}`);
    for (const { id, names, aliases } of records)
      for (const name of [...names, ...aliases]) {
        const [longest] = find(`about ${name}`, [kind]);
        assert.ok(longest?.ids.includes(id), `${kind}/${id}: ${name}`);
      }
  }
});

test('plain names take a short cut, and come out the same', () => {
  for (const data of [largeData, realContext.data]) {
    const names = [
      ...allKinds.flatMap(([kind]) =>
        recordsOf(data, kind).flatMap(({ names: own, aliases }) => [...own, ...aliases]),
      ),
      ...data.assets.flatMap(({ geography, operator = '' }) => [geography, operator]),
    ];
    for (const name of names) {
      const long = applySynonyms(tokenise(name)).map(({ text, surface }) => ({ text, surface }));
      const short = readName(name).map(({ text, surface }) => ({ text, surface }));
      assert.deepEqual(short, long, name);
    }
  }
});

test('names are found at every length, the longest first', () => {
  assert.deepEqual(find('crude oil production in June', ['measure']), [
    { words: 'crude oil production', ids: ['crude'] },
    { words: 'crude oil', ids: ['crude'] },
    { words: 'oil production', ids: ['combined'] },
    { words: 'crude', ids: ['crude'] },
  ]);
  assert.deepEqual(find('nothing here', ['measure']), []);
});

test('several records with one name are all reported', () => {
  const twin = { ...firstAsset, id: 'twin', name: 'Twin', aliases: [firstAsset.name] };
  const own = withData({ assets: [...largeData.assets, twin] });
  assert.deepEqual(find(firstAsset.name, ['asset'], own)[0]?.ids, [firstAsset.id, 'twin']);
});

test('ordinary names are found in singular and plural, proper names as they are', () => {
  assert.equal(find('petrol import', ['measure'])[0]?.ids[0], 'petrol-imports');
  assert.equal(find('a river', ['state']).length, 0);
  assert.equal(find('Rivers', ['state'])[0]?.ids[0], 'rivers');
});

test('a part in brackets is not needed', () => {
  const term = { ...firstTerm, id: 'fdp', term: 'Field development plan (FDP)', aliases: [] };
  const own = withData({ glossary: [...largeData.glossary, term] });
  assert.equal(find('field development plan', ['term'], own)[0]?.ids[0], 'fdp');
});

test('words have a root in common with their other forms', () => {
  const pairs = [
    ['refineries', 'refinery'],
    ['rigs', 'rig'],
    ['sold', 'sales'],
    ['locally', 'domestic'],
    ['produced', 'production'],
    ['taxes', 'tax'],
    ['processes', 'process'],
  ];
  for (const [a = '', b = ''] of pairs) assert.equal(rootOf(a), rootOf(b), `${a}, ${b}`);
  for (const word of ['gas', 'status', 'analysis', 'process']) assert.equal(rootOf(word), word);
  assert.notEqual(rootOf('import'), rootOf('export'));
});

test('a body joins what the glossary and the sources know about it', () => {
  const source = (id: string, publisherId: string, publisher: string) => ({
    ...firstSource,
    id,
    publisherId,
    publisher,
  });
  const term = (id: string, name: string, aliases: string[] = []): Entity.Term => ({
    ...firstTerm,
    id,
    term: name,
    aliases,
    category: 'institutions',
  });
  const bodies = listBodies({
    ...largeData,
    sources: [
      source('a', 'upstream', 'Upstream Commission'),
      source('b', 'nnpc', 'NNPC Ltd'),
      source('c', 'upstream', 'Upstream Commission'),
      source('d', 'paper', 'A newspaper'),
    ],
    glossary: [
      term('upstream-commission', 'The Commission', ['Upstream Commission', 'UC']),
      term('nnpc-limited', 'NNPC Limited', ['NNPC']),
      term('labs', 'Laboratory Authority'),
      { ...term('barrel', 'Barrel'), category: 'units' },
    ],
  });
  assert.deepEqual(
    [...bodies.values()],
    [
      {
        id: 'upstream',
        name: 'The Commission',
        aliases: ['Upstream Commission', 'UC', 'Upstream Commission'],
        term: 'upstream-commission',
        sources: ['a', 'c'],
      },
      {
        id: 'nnpc',
        name: 'NNPC Limited',
        aliases: ['NNPC', 'NNPC Ltd'],
        term: 'nnpc-limited',
        sources: ['b'],
      },
      { id: 'labs', name: 'Laboratory Authority', aliases: [], term: 'labs', sources: [] },
      { id: 'paper', name: 'A newspaper', aliases: [], sources: ['d'] },
    ],
  );
});

test('distance counts letters added, left out, replaced and swapped', () => {
  const cases: [string, string, number][] = [
    ['june', 'june', 0],
    ['jnue', 'june', 1],
    ['agust', 'august', 1],
    ['condensat', 'condensate', 1],
    ['prodcution', 'production', 1],
    ['cat', 'dog', 3],
    ['', 'abc', 3],
  ];
  for (const [a, b, distance] of cases) {
    assert.equal(distanceWithin(a, b, 3), distance, `${a}, ${b}`);
    assert.equal(distanceWithin(b, a, 3), distance, `${b}, ${a}`);
  }
  assert.ok(distanceWithin('production', 'condensate', 2) > 2);
  assert.ok(distanceWithin('a', 'abcdef', 2) > 2);
});

test('spelling is corrected with care', () => {
  const names = new Vocabulary('june july crude production price condensate gas'.split(' '));
  const cases: [string, string[]][] = [
    ['juen', ['june']],
    ['ujne', ['june']],
    ['jule', ['july', 'june']],
    ['prodution', ['production']],
    ['condnsat', ['condensate']],
    // Another first letter, too short, too far, or not a word.
    ['rice', []],
    ['gaz', []],
    ['gass', []],
    ['jan', []],
    ['crxxe', []],
    ['jun3', []],
  ];
  for (const [word, expected] of cases) assert.deepEqual(closestWords(word, names), expected, word);
});

test('ordinary words, companies and countries are never taken for a name', () => {
  const words =
    'rice loss given shown price slow affair oando seplat shell chevron angola ghana ' +
    'monthly earliest provision martin recession retirement wild competition capita';
  for (const word of words.split(' ')) assert.ok(lexicon.isKnown(word), word);
  // Words in the texts of the records as well, without being in any list.
  const own = withData({ glossary: [{ ...firstTerm, definition: 'Called petrel.' }] });
  assert.ok(own.isKnown('petrel'));
  assert.ok(!lexicon.isKnown('petrel'));
});

test('words that came close to a month or a measure are known', () => {
  // Each of these was once read as June, March, September, share, production or Nigeria.
  const words =
    'jude jane juno augustine marcy mary shane marsh swept slept shale condense productive prise ' +
    'nigerien fixtures daisy';
  for (const word of words.split(' ')) assert.ok(lexicon.isKnown(word), word);
});

test('a misspelt word is never read as one that changes nothing', () => {
  for (const word of ['shal', 'woudl', 'thier']) assert.deepEqual(lexicon.closest(word), [], word);
  assert.deepEqual(lexicon.closest('nigria'), ['nigeria']);
  assert.deepEqual(lexicon.closest('waht'), ['what']);
});

test('a word is shown the way the data or a module writes it', () => {
  const own = withData(
    {
      glossary: [
        ...largeData.glossary,
        { ...firstTerm, id: 'fdp', term: 'FDP', aliases: ['Approved plan'] },
      ],
    },
    ['August'],
  );
  assert.equal(own.display('fdp'), 'FDP');
  assert.equal(own.display('approved'), 'approved');
  assert.equal(own.display('august'), 'August');
  assert.equal(own.display('unheard'), 'unheard');
});
