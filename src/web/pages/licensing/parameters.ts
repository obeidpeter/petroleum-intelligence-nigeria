import { oncePer } from '../../../shared/once.ts';
import { oneOf, words } from '../../lib/query.ts';
import type { Site } from '../../lib/site.ts';
import { terrainsOf } from './blocks.ts';
import { roundsOf } from './round.ts';

/** What the address says for the blocks of every round. No round has this name. */
export const everyRound = 'all';

/** Longer than the name of any block or terrain. */
export const longestName = 40;

/** "Shallow water" in an address: "shallow-water". */
export const toValue = (terrain: string): string => terrain.toLowerCase().replace(/\W+/g, '-');

export const filtersOf = oncePer((site: Site) => {
  const rounds = roundsOf(site);
  return {
    q: words({ longest: longestName }),
    terrain: oneOf<string>({
      what: 'terrain',
      options: {
        '': 'All terrains',
        ...Object.fromEntries(terrainsOf(site).map((terrain) => [toValue(terrain), terrain])),
      },
      usual: '',
    }),
    round: oneOf<string>({
      what: 'round',
      options: {
        ...Object.fromEntries(rounds.map((round) => [round, `${round} round`])),
        [everyRound]: 'All rounds',
      },
      usual: rounds[0] ?? everyRound,
    }),
  };
});
