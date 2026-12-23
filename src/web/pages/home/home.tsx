import { formatNumber } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Entity } from '../../../shared/types.ts';
import { ExternalLink } from '../../components/link/external-link.tsx';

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

/** A plain list of the newest figures. The dashboard takes its place. */
export const HomePage = ({ figures }: HomeProps) => (
  <div class="top flow">
    <h1>The newest national figures</h1>
    <ul class="flow">
      {figures.map(({ id, name, unit, value, period, status, source }) => (
        <li key={id}>
          <b>{name}</b>: {formatNumber(value)} {unit} in {formatPeriod(period)} ({status}).{' '}
          <ExternalLink href={source.url}>{source.title}</ExternalLink>
        </li>
      ))}
    </ul>
  </div>
);
