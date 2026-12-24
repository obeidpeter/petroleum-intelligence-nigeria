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

function read(question: TaggedQuestion, ctx: Context): Reading | undefined {
  const units = readUnits(question, ctx);
  if (units)
    return {
      ...units,
      reason: `one measure in ${units.unit.surface}`,
      hasTime: units.part.periods.length > 0,
      reply: () => answerUnits(units),
    };
  const parts = readParts(question, ctx);
  if (parts)
    return {
      ...parts,
      reason: `the parts of ${parts.whole.measure.id}`,
      hasTime: parts.periods.length > 0,
      reply: () => answerParts(parts, ctx),
    };
  const share = readShare(question, ctx);
  if (share)
    return {
      ...share,
      reason: `${share.part.id} in percent of ${share.whole.id}`,
      hasTime: share.part.periods.length > 0,
      reply: () => answerShare(share, ctx),
    };
  return undefined;
}

const shareIntent: IntentModule = {
  priority: 70,
  words: ['convert', 'converted'],

  score(question, ctx): Score | null {
    const found = read(question, ctx);
    if (!found) return null;
    const { reason, uses, words = [], hasTime } = found;
    return { score: hasTime ? confidence.certain : confidence.likely, reason, uses, words };
  },

  run: (question, ctx) => read(question, ctx)?.reply() ?? null,
};
export default shareIntent;
