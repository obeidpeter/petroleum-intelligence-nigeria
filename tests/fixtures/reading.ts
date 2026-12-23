// Which records and places a question names, written as in tests/fixtures/names.ts.
import type { Context, TaggedQuestion } from '../../src/assistant/contract.ts';
import { namedRecords } from '../../src/assistant/intents/named.ts';
import { readAndTag } from '../../src/assistant/pipeline.ts';
import { spansOf } from '../../src/assistant/taggers/span.ts';
import { namedKinds } from '../../src/shared/kinds.ts';
import { realContext } from './assistant.ts';

/** The records and places in the order of the question: "asset/bonga", "asset/a|b", "state/edo". */
export function readingOf(question: string | TaggedQuestion, context: Context = realContext) {
  const read = typeof question === 'string' ? readAndTag(question, context) : question;
  return [
    ...namedRecords(read, context).map((span) => ({
      start: span.start,
      text: `${span.value.kind}/${[...span.value.ids].sort().join('|')}`,
    })),
    ...spansOf(read, 'place').map(({ start, value }) => ({
      start,
      text: `${value.kind}/${value.id}`,
    })),
  ]
    .sort((a, b) => a.start - b.start)
    .map(({ text }) => text);
}

/** Layers, routes, terms, guide sections and events have names made of ordinary words. */
export const isCommonName = (reading: string): boolean => {
  const [kind = ''] = reading.split('/');
  return kind in namedKinds && namedKinds[kind as keyof typeof namedKinds].isCommon;
};

/** What is wrong with a reading: a name that is missing, too many or refused. */
export function mistakesIn(question: string, expected: string): string[] {
  const found = readingOf(question);
  const listed = expected === '(none)' ? [] : expected.split(' ');
  const wanted = listed.filter((item) => !item.startsWith('-'));
  const refused = listed.filter((item) => item.startsWith('-')).map((item) => item.slice(1));
  const left = [...found];
  const missing = wanted.filter((item) => {
    const at = left.indexOf(item);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  return [
    ...missing.map((item) => `missing ${item}`),
    ...left.filter((item) => !isCommonName(item)).map((item) => `unexpected ${item}`),
    ...left.filter((item) => refused.includes(item)).map((item) => `wrong ${item}`),
  ];
}
