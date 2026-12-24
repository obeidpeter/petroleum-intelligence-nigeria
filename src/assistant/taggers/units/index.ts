// The unit a visitor wants a figure in: "in Bscf per day", "how many barrels", "per day". An amount
// with its unit, such as "a 10 tonne plant" or "above 1.7 million barrels", is none. The operations
// tagger reads those it can use.
import { convert } from '../../../shared/conversion.ts';
import { oncePer } from '../../../shared/once.ts';
import type { Context, Question, Tagger } from '../../contract.ts';
import { namesQuantity } from '../../lexicon/roots.ts';
import { numberIn } from '../numbers.ts';
import { sentencesOf, type Sentence } from '../sentence.ts';
import { range, spanOf } from '../span.ts';
import { readAmount, readDay, readPer, readUnitAt, scaleAlone } from './read.ts';

interface Found {
  tokens: number[];
  unit?: string;
  per?: string;
  /** An amount of something without "a day", which a "daily" in the same sentence completes. */
  takesDay?: boolean;
}

const unitTagger: Tagger = {
  words: (
    'barrel barrels litre litres gallon gallons tonne tonnes metre metres cubic kilogram kilograms ' +
    'naira dollar dollars thousands millions billions joules megawatt megawatts hour hours'
  ).split(' '),

  tag: (question, context) =>
    sentencesOf(question, context).flatMap((sentence) => {
      const found: Found[] = [];
      for (let at = sentence.start; at < sentence.end;) {
        const { end, item } = read(question, at);
        if (item) found.push(item);
        at = end;
      }
      // "How many trucks per day" asks for no unit.
      const hasFigure = sentence.indexes().some((at) => namesFigure(sentence, at));
      return joinDays(found)
        .filter(({ per }) => per !== 'day' || hasFigure)
        .map(({ tokens, unit, per }) =>
          spanOf(question, 'unit', tokens, {
            ...(unit ? { unit } : {}),
            ...(per ? { per } : {}),
            ...(unit && !isReachable(unit, context) ? { unsupported: true } : {}),
          }),
        );
    }),

  // "Day" in "barrels a day" is no time that was left unread.
  settle: (_, rival) =>
    rival.type === 'period' && rival.value.form === 'unread' ? 'own' : undefined,
};
export default unitTagger;

/** What starts at this word, and where to go on. */
function read(question: Question, at: number): { end: number; item?: Found } {
  const word = (index: number) => question.tokens[index]?.text ?? '';
  const skip = (end: number) => ({ end });
  const take = (end: number, item: Omit<Found, 'tokens'>) => ({
    end,
    item: { ...item, tokens: range(at, end) },
  });

  const day = readDay(question, at);
  if (day) return take(day, { per: 'day' });
  if (word(at) === 'per') {
    const price = readPer(question, at);
    return price ? take(price.end, { per: price.per }) : skip(at + 1);
  }
  const amount = readAmount(question, at);
  if (amount) return skip(amount.end);
  const found = readUnitAt(question, at);
  if (found) {
    // "A barrel" and "a million barrels" are amounts.
    if (/^(an?|one|half)$/.test(word(at - 1))) return skip(found.end);
    const { end, unit, perDay, isAmount } = found;
    return take(end, { unit, takesDay: isAmount && !perDay });
  }
  const scale = scaleAlone(word(at));
  const isAsked = /^(in|as|not|to)$/.test(word(at - 1)) && word(at + 1) !== 'of';
  return scale && isAsked && numberIn(question.tokens[at - 1]) === undefined
    ? take(at + 1, { unit: scale })
    : skip(at + 1);
}

const namesFigure = (sentence: Sentence, at: number) =>
  sentence.isMeasured(at) || namesQuantity(sentence.word(at));

/** "How many barrels do we produce per day" asks for barrels a day. */
function joinDays(found: readonly Found[]): Found[] {
  const day = found.find(({ per }) => per === 'day');
  const own = day && found.find(({ takesDay }) => takesDay);
  if (!day || !own?.unit) return [...found];
  const joined = {
    unit: /scf$/i.test(own.unit) ? `${own.unit}/d` : `${own.unit} a day`,
    tokens: [...own.tokens, ...day.tokens],
  };
  return found.filter((item) => item !== day).map((item) => (item === own ? joined : item));
}

/** Whether any figure of the site can be shown in a unit, for every unit that was asked for. */
const reachable = oncePer((): Map<string, boolean> => new Map());

function isReachable(unit: string, context: Context): boolean {
  const known = reachable(context);
  let found = known.get(unit);
  if (found === undefined) {
    const own = new Set([...context.measures.values()].map(({ measure }) => measure.unit));
    found = [...own].some((from) => convert(1, from, unit, 30) !== undefined);
    known.set(unit, found);
  }
  return found;
}
