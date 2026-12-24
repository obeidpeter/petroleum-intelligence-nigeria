// The map: its records by name, lists of them, the states and the map itself. Everything it says
// stands in data/assets, with the day on which the source said it.
import { oncePer } from '../../../shared/once.ts';
import type { Context, IntentModule, Span, TaggedQuestion } from '../../contract.ts';
import { spansOf } from '../../taggers/span.ts';
import { namedRecords } from '../named.ts';
import { readerOf, type Reader } from '../phrases.ts';
import { speaksOf, type Asset, type Plan } from './facts.ts';
import { aboutLists } from './list.ts';
import { aboutRecords } from './record.ts';

const placesIntent: IntentModule = {
  priority: 45,
  score: (question, context) => planFor(question, context)?.score ?? null,
  run: (question, context) => planFor(question, context)?.draft ?? null,
};
export default placesIntent;

/** score() and run() need the same work. */
const plans = oncePer<TaggedQuestion, { plan?: Plan | null }>(() => ({}));
const planFor = (question: TaggedQuestion, context: Context): Plan | null =>
  (plans(question).plan ??= makePlan(question, context));

function makePlan(question: TaggedQuestion, context: Context): Plan | null {
  const asked = spansOf(question, 'question')
    .map(({ value }) => value.word)
    .join();
  if (/why|how-much-is/.test(asked)) return null;

  const ofKind = (kind: string) =>
    spansOf(question, 'entity').filter(({ value }) => value.kind === kind);
  // "Who runs Egbin" is about the plant, and Egbin is a company as well.
  const best = namedRecords(question, context);
  const A = ofKind('asset').filter(({ start }) =>
    best.some((it) => it.start === start && /asset|body/.test(it.value.kind)),
  );
  // "All refineries but not Dangote" is about the others.
  if (
    spansOf(question, 'polarity').some(({ value }) =>
      A.some(({ start }) => value.negates.includes(start)),
    )
  )
    return null;
  const L = ofKind('layer');
  const B = ofKind('body').filter(({ start }) => !A.some((it) => it.start === start));
  const P = spansOf(question, 'place');

  // A subject that the site does not cover is for the intent that says why. "LNG projects" is a
  // name, and "is gas flowing through it" asks for the status.
  const isStatus = A.length > 0 && !asked.includes('how');
  const isOwn = ({ value, tokens }: Span<'topic'>) =>
    (isStatus && value.ids[0] === 'asset-activity') ||
    L.some((layer) => tokens.every((token) => layer.tokens.includes(token)));
  if (!spansOf(question, 'topic').every(isOwn)) return null;

  // "Which fields does Waltersmith operate": the name of the refinery stands for its company.
  const isCompany =
    L.length > 0 &&
    A.every(({ tokens }) => tokens.length === 1) &&
    question.tokens.some(({ text }) => /^(operat|own|run|manag|by$)/.test(text));
  if (A.length && !isCompany) {
    const reader = readerOf(question, { A, P, B });
    const named = A.map(({ value }) =>
      context.data.assets.filter(({ id }) => value.ids.includes(id)),
    );
    const partners = partnersOf(reader, named.flat(), context);
    return aboutRecords(reader, partners.length ? [partners] : named, context);
  }
  // "Is NNPC a company" asks what it is, and not for the places that it runs.
  if (
    !L.length &&
    /^is .* an? (\w+ )?company$/.test(question.tokens.map((it) => it.text).join(' '))
  )
    return null;
  const names = { L, P, B: [...B, ...A] };
  return aboutLists(readerOf(question, names), names, context);
}

/** "Which FPSO is at the Bonga field" asks about the vessel and not about the field. */
function partnersOf({ take, text }: Reader, named: readonly Asset[], { data }: Context): Asset[] {
  const word = / (?:which|what) (?:gas )?(\w+) .*A/.exec(text)?.[1] ?? '';
  const isKind = ({ name }: Asset) => speaksOf(name, word);
  if (!word || named.some(isKind)) return [];
  // Related records name each other.
  const found = data.assets.filter(
    (it) => isKind(it) && named.some(({ id }) => it.related?.includes(id)),
  );
  if (found[0]) take(`${word}|(serv|treat|tak|export|process|feed|connect)~|gas|oil|crude`);
  return found;
}
