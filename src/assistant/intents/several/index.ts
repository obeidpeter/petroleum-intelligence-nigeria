// Several figures in one reply: side by side, one against another, the same calculation for each,
// or added up where a balance says that they are parts of one whole. read.ts decides which.
import type { Context, Draft, IntentModule, Score, TaggedQuestion } from '../../contract.ts';
import { noFigureFor } from '../../respond/words.ts';
import { confidence } from '../confidence.ts';
import { versus } from './against.ts';
import { forEach } from './each.ts';
import { read, type Request, type Task } from './read.ts';
import { sideBySide } from './side.ts';
import { together } from './sum.ts';

const byTask: Record<Task, (request: Request, context: Context) => Draft | null> = {
  side: (request, context) => sideBySide(request, context),
  against: versus,
  minus: versus,
  each: forEach,
  sum: together,
};

const several: IntentModule = {
  priority: 75,
  words: ['both', 'each', 'together', 'altogether', 'plus'],

  score(question: TaggedQuestion, context): Score | null {
    const request = read(question, context);
    if (!request) return null;
    const { uses, words, parts, task } = request;
    return {
      score: parts.some((part) => part.periods.length) ? confidence.certain : confidence.likely,
      reason: `${parts.length} measures, ${task}`,
      uses,
      words,
    };
  },

  run(question, context): Draft | null {
    const request = read(question, context);
    const draft = request && byTask[request.task](request, context);
    if (!draft) return null;
    const { query } = draft;
    const { limited, shares } = request;
    return {
      ...draft,
      ...(limited && { kind: 'not_covered', title: noFigureFor(limited) }),
      query: { ...query, measures: [...query.measures, ...shares] },
    };
  },
};
export default several;
