import type { GalleryEntry } from '../../gallery/entry.ts';
import { factsheet, nuprcGas, nuprcOil, oil, rigs } from '../../gallery/examples.ts';
import { formatNumber } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { YearCoverage } from '../average/average.tsx';
import { SourceLink } from '../source/source.tsx';
import { sourceKinds, sourceUses } from '../../lib/labels.ts';
import { StatusWord } from '../status/status.tsx';
import { SiteLink } from '../link/site-link.tsx';
import { MonthsStrip } from '../months/months.tsx';
import { YearScale } from '../year-scale/year-scale.tsx';
import { Table } from './table.tsx';

const calendar = { from: '2024-01', to: '2026-12' };

interface Year {
  year: string;
  months: typeof oil;
}
const years: Year[] = ['2026', '2025', '2024'].map((year) => ({
  year,
  months: oil.filter(({ period }) => period.startsWith(year)),
}));
const extreme = ({ months }: Year, pick: (...values: number[]) => number) =>
  formatNumber(pick(...months.map(({ value }) => value ?? 0)));

const facilities = [
  {
    id: 'dangote',
    name: 'Dangote Petroleum Refinery',
    operator: 'Dangote Petroleum Refinery',
    capacity: '700,000 barrels a day',
  },
  {
    id: 'agbami',
    name: 'Agbami field',
    operator: 'Star Deep Water Petroleum',
    capacity: undefined,
  },
  {
    id: 'utorogu-gas-plant',
    name: 'Utorogu gas plant',
    operator: undefined,
    capacity: undefined,
  },
];

const titles = [
  {
    id: 'pia-2021',
    title: 'Petroleum Industry Act, 2021 (Act No. 6 of 2021)',
    publisher: 'Nigerian Upstream Petroleum Regulatory Commission',
    kind: 'legal',
    use: 'link',
  },
  {
    id: 'nmdpra-monthly-factsheet',
    title: 'NMDPRA midstream and downstream petroleum statistics, monthly factsheet',
    publisher: 'Nigerian Midstream and Downstream Petroleum Regulatory Authority',
    kind: 'statistics',
    use: 'aggregates',
  },
] as const;

/** From the NMDPRA fees of 2024. */
const costs = [
  { id: 'test', name: 'Pressure test authorisation', naira: 150_000 },
  { id: 'equipment', name: 'Certification of safety equipment', naira: 250_000 },
];

export default {
  title: 'Tables',
  about:
    'On phones a table of numbers scrolls, one of words turns each row into a block, and a long register leaves out what is absent.',
  examples: [
    {
      name: 'Numbers to compare, with a chosen row',
      content: (
        <Table
          caption="Oil and condensate, kb/d"
          showCaption
          rows={oil.slice(-6).reverse()}
          rowId={({ period }) => period}
          chosen="2026-10"
          columns={[
            { head: 'Month', cell: ({ period }) => formatPeriod(period) },
            { head: 'kb/d', number: true, cell: ({ value }) => value && formatNumber(value) },
            { head: 'Status', small: true, cell: ({ status }) => <StatusWord status={status} /> },
          ]}
        />
      ),
    },
    {
      name: 'Many columns, which scroll on a phone',
      content: (
        <Table
          caption="Oil and condensate by year, kb/d"
          tight
          rows={years}
          rowId={({ year }) => year}
          columns={[
            { head: 'Year', cell: ({ year }) => year },
            { head: 'Lowest month', number: true, cell: (row) => extreme(row, Math.min) },
            { head: 'Highest month', number: true, cell: (row) => extreme(row, Math.max) },
            { head: 'Months', cell: ({ months }) => <YearCoverage months={months} /> },
            { head: 'Publisher', cell: () => 'Nigerian Upstream Petroleum Regulatory Commission' },
            { head: 'Source', cell: () => <SourceLink {...nuprcOil} /> },
          ]}
        />
      ),
    },
    {
      name: 'Words, which become blocks on a phone',
      content: (
        <Table
          caption="Publications"
          phones="stack"
          rows={[
            { id: 'oil', name: 'Oil', source: nuprcOil, status: 'provisional' as const },
            { id: 'gas', name: 'Gas', source: nuprcGas, status: 'revised' as const },
            {
              id: 'nmdpra-monthly-factsheet',
              name: 'Fuel supply',
              source: factsheet,
              status: null,
            },
          ]}
          rowId={({ id }) => id}
          chosen="gas"
          columns={[
            {
              head: 'Publication',
              cell: ({ id, name }) => <SiteLink to={`sources/${id}`}>{name}</SiteLink>,
            },
            { head: 'Source', cell: ({ source }) => <SourceLink {...source} /> },
            {
              head: 'Status of the newest month',
              cell: ({ status }) => status && <StatusWord status={status} />,
            },
          ]}
        />
      ),
    },
    {
      name: 'A long register, brief on a phone',
      content: (
        <Table
          caption="Facilities on record"
          phones="brief"
          rows={facilities}
          rowId={({ id }) => id}
          columns={[
            {
              head: 'Facility',
              cell: ({ id, name }) => <SiteLink to={`map/${id}`}>{name}</SiteLink>,
            },
            { head: 'Operator', cell: ({ operator }) => operator },
            { head: 'Capacity', number: true, cell: ({ capacity }) => capacity },
          ]}
        />
      ),
    },
    {
      name: 'Parts of one table, which keep their columns',
      content: (
        <Table
          caption="Two kinds of facilities"
          phones="brief"
          groups={[
            { id: 'example-refineries', title: 'Refineries', rows: facilities.slice(0, 1) },
            { id: 'example-gas', title: 'Fields and gas plants', rows: facilities.slice(1) },
          ]}
          rowId={({ id }) => id}
          columns={[
            {
              head: 'Facility',
              cell: ({ id, name }) => <SiteLink to={`assets/${id}`}>{name}</SiteLink>,
            },
            { head: 'Operator', cell: ({ operator }) => operator },
          ]}
        />
      ),
    },
    {
      name: 'Titles with their publishers',
      content: (
        <Table
          caption="Sources"
          phones="brief"
          rows={titles}
          rowId={({ id }) => id}
          columns={[
            {
              head: 'Title',
              plain: true,
              cell: ({ id, title }) => <SiteLink to={`sources/${id}`}>{title}</SiteLink>,
              below: ({ publisher }) => publisher,
            },
            { head: 'Kind', small: true, oneLine: true, cell: ({ kind }) => sourceKinds[kind] },
            { head: 'Use', small: true, oneLine: true, cell: ({ use }) => sourceUses[use].label },
          ]}
        />
      ),
    },
    {
      name: 'Years in the head, above the months of each row',
      content: (
        <Table
          caption="Months on record"
          phones="brief"
          rows={[
            { id: 'combined', name: 'Oil and condensate', months: oil },
            { id: 'rigs-active', name: 'Active rigs', months: rigs },
          ]}
          rowId={({ id }) => id}
          columns={[
            {
              head: 'Measure',
              cell: ({ id, name }) => <SiteLink to={`catalogue/${id}`}>{name}</SiteLink>,
            },
            {
              head: 'Months on record',
              headAs: <YearScale {...calendar} />,
              cell: ({ months }) => <MonthsStrip months={months} {...calendar} />,
              below: ({ months }) => `${months.length} months`,
            },
          ]}
        />
      ),
    },
    {
      name: 'With a sum',
      content: (
        <Table
          caption="Two fees of a plant"
          phones="stack"
          rows={costs}
          sum={{ id: 'sum', name: 'Together', naira: 400_000 }}
          rowId={({ id }) => id}
          columns={[
            { head: 'Cost', cell: ({ name }) => name },
            { head: 'Naira', number: true, cell: ({ naira }) => formatNumber(naira, 0) },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
