import { latestPeriod } from '../../../shared/freshness.ts';
import { entriesOf } from '../../lib/entries.ts';
import type { PageModule } from '../../lib/page.ts';
import { HomePage, type HomeProps } from './home.tsx';

export default {
  id: 'home',
  paths: ['/'],
  load: ({ site }) => ({
    figures: site.series.flatMap(({ id, name, unit, source, observations }) => {
      const period = latestPeriod(observations);
      const row = observations.find((item) => item.period === period);
      if (!period || !row || row.value === null) return [];
      const { title, url } = site.get('sources', source);
      const { value, status } = row;
      return { id, name, unit, value, period, status, source: { title, url } };
    }),
  }),
  head: () => ({
    title: 'Nigerian oil and gas figures',
    description:
      'The newest national figures for Nigerian oil and gas, each with its month, its status and its source.',
  }),
  component: HomePage,
  addresses: () => ['/'],
  search: (site) => entriesOf(site, 'home'),
} satisfies PageModule<HomeProps>;
