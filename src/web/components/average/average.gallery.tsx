import type { GalleryEntry } from '../../gallery/entry.ts';
import { oil, rigs } from '../../gallery/examples.ts';
import { Average, YearCoverage } from './average.tsx';

const of = (months: typeof oil, year: string) =>
  months.filter(({ period }) => period.startsWith(year));

export default {
  title: 'Averages',
  about: 'Whoever shows an average says how it was worked out and which months are in it.',
  examples: [
    {
      name: 'The four kinds',
      content: (
        <div class="flow">
          <Average
            value={1657.965}
            unit="kb/d"
            digits={2}
            kind="by-days"
            months="January to November 2026, provisional"
          />
          <Average value={7.414} unit="Bscf/d" digits={2} kind="volume-by-days" months="2025" />
          <Average
            value={28.8}
            unit="%"
            digits={1}
            kind="total-by-total"
            months="2025, October to December provisional"
          />
          <Average
            value={39.2}
            unit="rigs"
            digits={1}
            kind="simple"
            months="January to October 2025"
          />
        </div>
      ),
    },
    {
      name: 'The months behind a yearly figure',
      content: (
        <>
          <YearCoverage months={of(oil, '2025')} />
          <YearCoverage months={of(oil, '2026')} />
          <YearCoverage months={of(rigs, '2025')} />
          <YearCoverage months={[]} />
        </>
      ),
    },
  ],
} satisfies GalleryEntry;
