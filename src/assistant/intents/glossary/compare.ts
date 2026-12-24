// "What is the difference between X and Y", "is X the same as Y", "is it X or Y": both definitions.
import type { Context } from '../../contract.ts';
import { listOf, lowerFirst, upperFirst } from '../../respond/words.ts';
import { spansOf } from '../../taggers/span.ts';
import type { Entity } from '../../../shared/types.ts';
import { confidence } from '../confidence.ts';
import { saysSomething } from '../text-words.ts';
import type { Reply } from '../reply.ts';
import { answerFrom, entryOf, termOf } from './entry.ts';
import { comparing, type Request } from './read.ts';

/** The parts of the industry, which a visitor asks to choose between. */
const sectors = /^(upstream|midstream|downstream)$/;

export function compareReply(request: Request, context: Context): Reply | undefined {
  const { question, terms } = request;
  const { tokens, spans } = question;
  const entries = terms.flatMap(({ id }) => termOf(id, context) ?? []);
  const [first, ...others] = entries;
  if (!first || entries.length !== terms.length) return undefined;
  const inName = new Set(terms.flatMap((term) => term.tokens));
  /** "Upstream or downstream", but not "my permit before or after the register". */
  const isBetween = (index: number) => inName.has(index - 1) || inName.has(index + 1);
  const isCompared =
    tokens.some(({ text, index }) => comparing.test(text) && (text !== 'or' || isBetween(index))) ||
    spansOf(question, 'operation').some(({ value }) => /^(compare|difference)$/.test(value.name));
  // "LPG and LNG" are explained in one entry.
  const surfaces = terms.flatMap((term) => term.surfaces);
  if (!isCompared || (surfaces.length < 2 && !/ and /.test(first.term))) return undefined;
  const isUnused = spans.some(
    (span) =>
      ['period', 'place', 'topic', 'unit'].includes(span.type) &&
      !span.tokens.every((index) => inName.has(index)),
  );
  if (isUnused) return undefined;
  const title = listOf(
    entries.map(
      ({ term }, at) =>
        // "Petrol (PMS) and diesel (AGO)". An entry for two terms gets the name that was asked for.
        [others.length && / and /.test(term) ? upperFirst(terms[at]!.surfaces[0]!) : term].map(
          (name) => (at ? lowerFirst(name) : name),
        )[0]!,
    ),
  );
  const sector = sectorOf(first, others);
  const shown = sector ? [first, ...entriesOf(sector, context)] : entries;
  return {
    score: confidence.certain,
    reason: 'the question compares words that the glossary has',
    uses: spans.filter(
      (span) =>
        span.tokens.every((index) => inName.has(index)) ||
        span.type === 'question' ||
        span.type === 'operation',
    ),
    words: tokens
      .filter(
        (token) => inName.has(token.index) || !saysSomething(token) || comparing.test(token.text),
      )
      .map(({ index }) => index),
    draft: answerFrom(shown, others.length ? 'compare' : 'define', context, {
      title: sector ? first.term : title,
      reading: sector
        ? `Which part of the industry ${lowerFirst(first.term)} belongs to, from the glossary.`
        : others.length
          ? `What ${lowerFirst(title)} mean, from the glossary.`
          : `${upperFirst(listOf(surfaces))}, which the glossary explains in one entry.`,
      blocks: sector
        ? [
            { type: 'text', label: 'Answer', text: sector },
            ...shown.flatMap((entry) => entryOf(entry).slice(0, 1)),
          ]
        : entries.flatMap((entry) => entryOf(entry)),
    }),
  };
}

/**
 * "Is refining upstream or downstream?" The entry of the thing itself says where it belongs, and
 * that can be a part that the question does not name.
 */
const sectorOf = ({ id, definition }: Entity.Term, others: readonly Entity.Term[]) =>
  others.length && !sectors.test(id) && others.every((it) => sectors.test(it.id))
    ? definition.split(/(?<=\.) (?=[A-Z])/).find((text) => /\b(up|mid|down)stream\b/.test(text))
    : undefined;

const entriesOf = (sentence: string, context: Context): Entity.Term[] => {
  const [name = ''] = /\b(up|mid|down)stream\b/.exec(sentence) ?? [];
  return [termOf(name, context) ?? []].flat();
};
