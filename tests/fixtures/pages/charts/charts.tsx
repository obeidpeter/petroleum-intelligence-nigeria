import type { BarsIslandProps } from '../../../../src/web/components/chart/bars.island.tsx';
import type { ChartIslandProps } from '../../../../src/web/components/chart/chart.island.tsx';
import { Section } from '../../../../src/web/components/section/section.tsx';
import { Island } from '../island.tsx';

export interface ChartsProps {
  lines: ChartIslandProps;
  parts: BarsIslandProps | undefined;
}

export const ChartsPage = ({ lines, parts }: ChartsProps) => (
  <>
    <h1>Charts</h1>
    <Section id="lines" title={lines.title}>
      <Island of="chart/chart" when="now" props={lines} />
    </Section>
    {parts && (
      <Section id="parts" title={parts.data.title}>
        <Island of="chart/bars" when="now" props={parts} />
      </Section>
    )}
  </>
);
