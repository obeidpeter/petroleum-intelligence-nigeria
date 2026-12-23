// Finds the subjects that the site has no figures on, from data/topics/: "oil price", "exports".
import type { Tagger } from '../../contract.ts';
import { longestNames } from '../names.ts';
import { range, spanOf } from '../span.ts';

const topics: Tagger = {
  tag: (question, { lexicon }) =>
    longestNames(lexicon.find(question, ['topic']), ['topic']).map(({ ids, start, end, options }) =>
      spanOf(question, 'topic', range(start, end), { ids }, options),
    ),
};
export default topics;
