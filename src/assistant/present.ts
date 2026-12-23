import { display } from './common.ts';
import { formatPeriod } from '../shared/periods.ts';
import type { Answer, AnswerLine, SiteData } from '../shared/types.ts';
import type { AskResponse, Block } from './contract.ts';

function toLine(block: Block): AnswerLine {
  const { label } = block;
  switch (block.type) {
    case 'text':
      return { type: label, text: block.text };
    case 'stat':
      return {
        type: label,
        text: [
          block.period && formatPeriod(block.period),
          display(block.value, block.unit) + ' ' + block.unit,
          block.status,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    case 'calc': {
      const result =
        block.value === undefined
          ? ''
          : display(block.value, block.unit) + ' ' + (block.unit ?? '');
      return {
        type: label === 'Change' ? 'Calculation' : label,
        text: [label === 'Change' ? '' : result, block.text].filter(Boolean).join(' · '),
      };
    }
    case 'list':
      return { type: label, text: block.items.map((i) => i.text).join('\n') };
    case 'table': {
      const rows = block.rows.map((row) =>
        row.map((cell, i) =>
          typeof cell === 'number' ? display(cell, block.columns[i]) : (cell ?? 'Unavailable'),
        ),
      );
      return {
        type: label,
        text: [block.columns, ...rows].map((row) => row.join(' · ')).join('\n'),
        table: { columns: block.columns, rows },
      };
    }
  }
}

/** Keep the briefing, dashboard links and older API clients on the same calculations. */
export function present(
  answer: AskResponse,
  data: SiteData,
  question: string,
): AskResponse & Answer {
  const { query, blocks, interpretation, title, coverage } = answer;
  const lines = blocks.map(toLine);
  if (interpretation && interpretation !== title && !lines.some((l) => l.text === interpretation))
    lines.push({ type: 'Interpretation', text: interpretation });
  if (coverage) lines.push({ type: 'Coverage', text: coverage.text });
  const series =
    answer.kind === 'answer' && query.intent === 'series' && query.measures.length === 1
      ? data.series.find((s) => s.id === query.measures[0])
      : undefined;
  const atlas = answer.links.find((link) => link.href.startsWith('#atlas/'))?.href.slice(7);
  return {
    ...answer,
    lines,
    sources: answer.citations,
    ...(series && query.periods.length
      ? {
          metric: series.id,
          periods: query.periods,
          chart: /\b(chart|plot|graph|trend)\b/i.test(question),
        }
      : {}),
    ...(atlas ? { atlas } : {}),
  };
}
