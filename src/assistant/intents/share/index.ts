// One figure seen in another way: as a percentage of another figure, in its parts, or in another
// unit. A question about several figures without one of these is for intents/several/.
import type { Context, Draft, IntentModule, Score, Span, TaggedQuestion } from '../../contract.ts';
import { confidence } from '../confidence.ts';
import { answerParts, readParts } from './parts.ts';
import { answerShare, readShare } from './percent.ts';
import { answerUnits, readUnits } from './units.ts';

interface Reading {
  reason: string;
  uses: Span[];
  words?: number[];
  hasTime: boolean;
  reply(): Draft | null;
}

function read(question: TaggedQuestion, context: Context): Reading | undefined {
  const units = readUnits(question, context);
  if (units)
    return {
      ...units,
      reason: `one measure in ${units.unit.surface}`,
      hasTime: units.part.periods.length > 0,
      reply: () => answerUnits(units),
    };
  const parts = readParts(question, context);
  if (parts)
    return {
      ...parts,
      reason: `the parts of ${parts.whole.measure.id}`,
      hasTime: parts.periods.length > 0,
      reply: () => answerParts(parts, context),
    };
  const share = readShare(question, context);
  if (share)
    return {
      ...share,
      reason: `${share.part.id} in percent of ${share.whole.id}`,
      hasTime: share.part.periods.length > 0,
      reply: () => answerShare(share, context),
    };
  return undefined;
}

const shareIntent: IntentModule = {
  priority: 70,
  words: ['convert', 'converted'],

  score(question, context): Score | null {
    const found = read(question, context);
    if (!found) return null;
    const { reason, uses, words = [], hasTime } = found;
    return { score: hasTime ? confidence.certain : confidence.likely, reason, uses, words };
  },

  run: (question, context) => read(question, context)?.reply() ?? null,
};
export default shareIntent;
