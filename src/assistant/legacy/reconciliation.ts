import { cite, line, response, type LegacyIntent } from './question.ts';

export const reconciliation: LegacyIntent = ({ data, q }) => {
  if (!/conflict|discrepan|different figure|different number|misprint|1,687,710/.test(q)) return;
  return response(
    'How the oil figures were reconciled',
    [
      line('Reported fact', data.reconciliation),
      line(
        'Method',
        'The pilot uses the regulator’s table and records its stated units and reporting period with every export.',
      ),
    ],
    ['oil', 'oilOctober']
      .filter((id) => data.sources[id])
      .map((id) => cite(data, id, 'October 2026')),
  );
};
