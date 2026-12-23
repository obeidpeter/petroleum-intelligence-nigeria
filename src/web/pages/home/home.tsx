import { formatNumber } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Entity } from '../../../shared/types.ts';
import { ExternalLink } from '../../components/link/external-link.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Table } from '../../components/table/table.tsx';

export interface HomeProps {
  figures: {
    id: string;
    name: string;
    unit: string;
    value: number;
    period: string;
    status: Entity.Observation['status'];
    source: { title: string; url: string };
  }[];
}

/** A plain table of the newest figures. The dashboard takes its place. */
export const HomePage = ({ figures }: HomeProps) => (
  <PageTop title="The newest national figures">
    <Table
      caption="The newest national figures"
      columns={[
        { head: 'Figure', cell: ({ name }) => name },
        {
          head: 'Value',
          cell: ({ value, unit }) => `${formatNumber(value)} ${unit}`,
          number: true,
        },
        { head: 'Month', cell: ({ period }) => formatPeriod(period) },
        { head: 'Status', cell: ({ status }) => status },
        {
          head: 'Source',
          cell: ({ source }) => <ExternalLink href={source.url}>{source.title}</ExternalLink>,
          small: true,
        },
      ]}
      rows={figures}
      rowId={({ id }) => id}
      phones="stack"
    />
  </PageTop>
);
