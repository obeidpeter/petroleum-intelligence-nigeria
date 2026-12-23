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

/** A plain table of the newest figures. The dashboard takes its place. */
export const HomePage = ({ figures }: HomeProps) => (
  <div class="top flow">
    <h1>The newest national figures</h1>
    <div class="scroll" tabindex={0} role="region" aria-label="The newest national figures">
      <table>
        <thead>
          <tr>
            <th scope="col">Figure</th>
            <th scope="col">Value</th>
            <th scope="col">Month</th>
            <th scope="col">Status</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          {figures.map(({ id, name, unit, value, period, status, source }) => (
            <tr key={id}>
              <th scope="row">{name}</th>
              <td>
                {formatNumber(value)} {unit}
              </td>
              <td>{formatPeriod(period)}</td>
              <td>{status}</td>
              <td>
                <ExternalLink href={source.url}>{source.title}</ExternalLink>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);
