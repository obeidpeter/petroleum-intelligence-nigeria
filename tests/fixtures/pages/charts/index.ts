// A page that only test builds have. It draws any measures of the site in any way, so that the tests
// can compare what a reader sees with the records in data/. The real pages ask in the same way.
import { chartProps, partsProps } from '../../../../src/web/components/chart/chart-props.ts';
import type { ChartMode } from '../../../../src/web/components/chart/figures.ts';
import type { PageModule } from '../../../../src/web/lib/page.ts';
import { ChartsPage, type ChartsProps } from './charts.tsx';

const modes = ['value', 'index', 'yoy', 'mom'];

export default {
  id: 'charts',
  paths: ['/charts'],
  load({ site, query, today }) {
    const given = (name: string) => {
      const value = query.get(name);
      return value ? { [name]: value } : {};
    };
    const mode = modes.find((name) => name === query.get('mode')) as ChartMode | undefined;
    const lines = chartProps(site, {
      ...{ id: 'lines', measures: (query.get('s') ?? 'combined,crude').split(',') },
      ...given('from'),
      ...given('to'),
      ...(mode ? { mode } : {}),
      ...(query.has('panels') ? { panels: true } : {}),
    });
    const parts = partsProps(site, {
      ...{ id: 'parts', title: 'Where the gas went', total: 'gas' },
      parts: ['gas-field-use', 'domestic', 'gas-exports', 'gas-flared', 'gas-shrinkage'],
      ...(query.get('month') ? { month: query.get('month') ?? '' } : {}),
    });
    return {
      lines: { ...lines, openedOn: today },
      parts: parts && { ...parts, openedOn: today },
    };
  },
  head: () => ({
    title: 'Charts for tests',
    description: 'A page that only test builds have, with charts of the figures on record.',
  }),
  component: ChartsPage,
  addresses: () => ['/charts'],
} satisfies PageModule<ChartsProps>;
