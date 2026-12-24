import { entriesOf } from '../../lib/entries.ts';
import type { PageModule } from '../../lib/page.ts';
import { quote } from '../../lib/query.ts';
import { toDescription, toTitle } from '../../lib/text.ts';
import { LicensingPage } from './licensing.tsx';
import { load, type LicensingProps } from './load.ts';
import { everyRound } from './parameters.ts';
import { formatCount } from '../../../shared/format.ts';
import { upperFirst } from '../../../shared/words.ts';

export default {
  id: 'licensing',
  paths: ['/licensing'],
  nav: { order: 50, place: 'menu' },
  load,
  head({ round, blocks }) {
    const { q, terrain, terrains, count, total } = blocks;
    const label = terrains.find(({ value }) => value === terrain)?.label;
    const chosen = [q && quote(q), label, blocks.round === everyRound && 'all rounds']
      .filter(Boolean)
      .join(', ');
    const subject = `${round.name} licensing round`;
    return {
      title: chosen
        ? toTitle(`Blocks: ${chosen}`, `, ${subject}`)
        : toTitle(subject, ': dates, blocks, fees and rules', ': dates and rules'),
      description: toDescription(
        chosen
          ? `${upperFirst(formatCount(count, 'block'))} of ${total} for ${chosen}, with the dates, the fees and the rules of the ${subject}.`
          : `What is open now in the ${subject} for oil and gas in Nigeria, the dates, who may bid, what it costs and the blocks on offer.`,
      ),
    };
  },
  component: LicensingPage,
  addresses: () => ['/licensing'],
  examples: () => [
    '/licensing?terrain=onshore',
    '/licensing?q=2a13&terrain=shallow-water',
    `/licensing?round=${everyRound}`,
  ],
  search: (site) => entriesOf(site, 'licensing'),
} satisfies PageModule<LicensingProps>;
