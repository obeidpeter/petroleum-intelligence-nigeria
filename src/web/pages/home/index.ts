import { oncePer } from '../../../shared/once.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { entriesOf } from '../../lib/entries.ts';
import type { PageModule } from '../../lib/page.ts';
import type { Site } from '../../lib/site.ts';
import { toDescription, toTitle } from '../../lib/text.ts';
import { datesAhead, newestChanges } from './agenda.ts';
import { facilitiesOf } from './facilities.ts';
import { gasParts } from './gas.ts';
import { HomePage, type HomeProps } from './home.tsx';
import { findingOf, freshnessItems, newestFigures } from './newest.ts';
import { oilTrend } from './oil.ts';

/** The parts that are the same on every day. */
const lasting = oncePer((site: Site) => ({
  oil: oilTrend(site),
  gas: gasParts(site),
  changes: newestChanges(site),
  facilities: facilitiesOf(site),
}));

export default {
  id: 'home',
  paths: ['/'],
  load: ({ site, today }) => ({
    today,
    finding: findingOf(site, today),
    freshness: freshnessItems(site, today),
    figures: newestFigures(site, today),
    dates: datesAhead(site, today),
    ...lasting(site),
  }),
  head: ({ finding: { title, period } }) => ({
    title: toTitle(`Nigerian oil, gas and fuel figures, ${formatPeriod(period)}`),
    description: toDescription(
      `${title}. Gas, rigs, fuel and prices too, each with its status and source.`,
    ),
  }),
  component: HomePage,
  prepare: (site) => void lasting(site),
  addresses: () => ['/'],
  search: (site) => entriesOf(site, 'home'),
} satisfies PageModule<HomeProps>;
