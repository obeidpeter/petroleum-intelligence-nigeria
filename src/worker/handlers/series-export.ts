import { toCsv } from '../../shared/csv.ts';
import { listMeasures } from '../../shared/measures.ts';
import { isPeriod, monthsBetween, periodRange } from '../../shared/periods.ts';
import { cacheControl } from '../headers.ts';
import type { Handler } from '../router.ts';
import { Refusal } from '../respond.ts';

// Resolve only a public monthly series. Do not accept expressions, arbitrary
// field names, raw rows supplied by a browser, or a role from URL parameters.
export const exportSeries: Handler = ({ data, url }) => {
  const p = url.searchParams;
  const from = p.get('from') ?? '',
    to = p.get('to') ?? '',
    id = p.get('s');
  if (
    !isPeriod(from) ||
    !isPeriod(to) ||
    from > to ||
    monthsBetween(from, to) >= 360 ||
    [...p.keys()].some((k) => !['s', 'from', 'to'].includes(k) || p.getAll(k).length !== 1)
  )
    throw new Refusal('Choose one series and a valid period of up to 360 months.', 400);
  const m = listMeasures(data).find((s) => s.id === id);
  if (!m) throw new Refusal('Unknown public series.', 404);
  const observations = new Map(m.months.map((o) => [o.period, o]));
  const rows = periodRange(from, to).map((month) => {
    const record = observations.get(month);
    const sources = [...new Set(record?.sources.length ? record.sources : m.sources)].map((i) =>
      data.sources.find((s) => s.id === i),
    );
    return [
      m.id,
      m.name,
      month,
      record?.value ?? null,
      m.unit,
      record?.status ?? 'no_record',
      m.formula ? 'Calculated' : 'Published series',
      sources.map((s) => s?.title).join(' | '),
      sources.map((s) => s?.url).join(' | '),
      sources.map((s) => s?.period ?? s?.published).join(' | '),
      sources.map((s) => s?.checkedOn).join(' | '),
      record?.revisionNote ?? '',
      record?.note ?? '',
      m.description,
      m.method ?? '',
    ];
  });
  return new Response(
    toCsv([
      [
        'series',
        'name',
        'period',
        'value',
        'unit',
        'status',
        'basis',
        'source',
        'source_url',
        'source_period',
        'checked_on',
        'revision',
        'note',
        'definition',
        'method',
      ],
      ...rows,
    ]),
    {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="' + m.id + '-' + from + '-' + to + '.csv"',
        'Cache-Control': cacheControl.never,
      },
    },
  );
};
