// What becomes of a question when all taggers read it together. See tests/fixtures/mixed.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { account } from '../../../../src/assistant/account/index.ts';
import type { Span, TaggedQuestion } from '../../../../src/assistant/contract.ts';
import { readAndTag } from '../../../../src/assistant/pipeline.ts';
import { isCommonName } from '../../../fixtures/reading.ts';
import { realContext as context } from '../../../fixtures/assistant.ts';
import { mixed } from '../../../fixtures/mixed.ts';
import { sayOperation } from '../../../fixtures/operations.ts';

/** What a span says, and whether the list may leave it out. */
function say(span: Span, { tokens }: TaggedQuestion): { text: string; isMinor?: boolean } {
  switch (span.type) {
    case 'measure': {
      const { ids, partial } = span.value;
      return { text: partial ? `${ids[0]}?` : ids.join('/') };
    }
    case 'period': {
      const { value } = span;
      if (value.form === 'month') return { text: value.month };
      if (value.form === 'span') return { text: `${value.from}..${value.to}` };
      return { text: value.form === 'last' ? `last ${value.count}` : value.form };
    }
    case 'operation':
      return { text: sayOperation(span.value) };
    case 'unit': {
      const { unit, per } = span.value;
      return { text: unit ? `in ${unit}` : `per ${per}` };
    }
    case 'entity':
    case 'place': {
      const { kind } = span.value;
      const id = span.type === 'place' ? span.value.id : span.value.ids.join('|');
      const text = `${kind}/${id}`;
      // The abbreviation of a body is a term as well.
      return { text, isMinor: isCommonName(text) };
    }
    case 'topic':
      return { text: span.value.ids.map((id) => `#${id}`).join() };
    case 'question':
      return {
        text: `?${span.value.word}`,
        isMinor: /^(what|which|how-much|how-many)$/.test(span.value.word),
      };
    case 'polarity':
      return {
        text: `not ${span.value.negates.map((at) => tokens[at]?.text).join(' ')}`,
        isMinor: !span.value.negates.length,
      };
    case 'smalltalk':
      return { text: `~${span.value.act}`, isMinor: span.value.act === 'courtesy' };
  }
}

/** The words that no span covers and that are no filler. */
function leftIn(question: TaggedQuestion): string[] {
  const { blocking } = account(question, { uses: question.spans });
  const words = blocking.flatMap(({ surface }) => surface.toLowerCase().split(/[\s,?]+/));
  return words.filter((word) => word).sort();
}

test('two hundred questions that mix parts say what they were written to say', () => {
  assert.equal(mixed.length, 200);
  assert.equal(new Set(mixed.map(({ question }) => question)).size, 200);
  const wrong = mixed.flatMap(({ question: text, says, left }) => {
    const question = readAndTag(text, context);
    const missing = [...says];
    const extra = question.spans.flatMap((span) => {
      const { text: found, isMinor } = say(span, question);
      const at = missing.indexOf(found);
      if (at >= 0) missing.splice(at, 1);
      return at >= 0 || isMinor ? [] : found;
    });
    const unread = leftIn(question);
    const problems = [
      ...missing.map((item) => `missing ${item}`),
      ...extra.map((item) => `not said ${item}`),
      ...(unread.join() === [...left].sort().join() ? [] : [`left over: ${unread.join(', ')}`]),
    ];
    return problems.length ? [`${text}\n    ${problems.join('\n    ')}`] : [];
  });
  assert.deepEqual(wrong, []);
});
