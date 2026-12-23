// The assistant under test. It still is the first one, whose answers have another shape, so this
// file translates them. The translation is rough, because that assistant does not say how it read a
// question. Replace all of this with a call to the new assistant once it exists.
import { fileURLToPath } from 'node:url';
import type { AskResponse, Block, Kind, ParsedQuery } from '../../src/assistant/contract.ts';
import { answerQuestion } from '../../src/assistant/legacy/index.ts';
import { publicDataset } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';
import { toId } from '../../src/shared/ids.ts';
import { isPublished } from '../../src/shared/observation.ts';
import { monthNames } from '../../src/shared/periods.ts';
import type { Answer, AnswerLine } from '../../src/shared/types.ts';

/** The last month of each series when the first assistant was scored. */
const lastMonths: Record<string, string> = {
  combined: '2026-11',
  crude: '2026-11',
  gas: '2026-08',
  domestic: '2026-08',
};

/**
 * True for the months that the first assistant is asked about. It answers from these only, and the
 * expected figures come from these only, so a data refresh does not change its score.
 */
export const isAsked = (series: string, period: string): boolean =>
  period >= '2026-01' && period <= (lastMonths[series] ?? '');

const data = await loadData(fileURLToPath(new URL('../../data', import.meta.url)));
const dataset = publicDataset({
  ...data,
  series: data.series.map((series) => ({
    ...series,
    observations: series.observations.filter(({ period }) => isAsked(series.id, period)),
  })),
});

const kinds: Record<string, Kind> = {
  'Which measure should I use?': 'clarify',
  'Choose up to two months': 'clarify',
  'Reviewer permission required': 'denied',
  'State-level series unavailable': 'not_covered',
  'The evidence does not answer that question': 'not_covered',
  'Annual aggregate unavailable': 'not_covered',
  'Reporting year unavailable': 'not_covered',
  'A requested period is unavailable': 'not_covered',
};

const namesMonth = new RegExp(
  `20\\d\\d-\\d\\d|\\b(${monthNames.map((name) => name.slice(0, 3)).join('|')})`,
  'i',
);

export function ask(question: string): AskResponse {
  const answer = answerQuestion(dataset, question);
  const kind = kinds[answer.title] ?? 'answer';
  return {
    kind,
    title: answer.title,
    interpretation: answer.title,
    query: {
      intent: 'none',
      operation: 'none',
      measures: answer.metric ? [answer.metric] : [],
      periods: answer.periods ?? [],
      entities: [],
      ...(kind === 'answer' ? readAnswer(answer, question) : {}),
    },
    blocks: [...stats(answer), ...answer.lines.flatMap(toBlocks)],
    citations: answer.sources.map(({ title, url, period }) => ({
      id: data.sources.find((source) => source.url === url)?.id ?? '',
      title,
      url,
      period,
      checkedOn: dataset.checkedOn,
    })),
    links: [],
  };
}

function readAnswer(answer: Answer, question: string): Partial<ParsedQuery> {
  if (answer.metric) {
    // It takes the latest month exactly when the question names none.
    const single = namesMonth.test(question) ? 'point' : 'latest';
    return { intent: 'series', operation: answer.periods?.[1] ? 'compare' : single };
  }
  if (answer.atlas) {
    const places = answer.lines[0]?.text ?? '';
    const assets = dataset.gis.assets.filter((asset) => places.includes(asset.name));
    return { intent: 'asset', operation: 'locate', entities: assets.map((asset) => asset.id) };
  }
  if (answer.title === 'How the oil figures were reconciled')
    return { intent: 'reconciliation', operation: 'describe' };
  return {
    intent: 'glossary',
    operation: 'define',
    entities: [toId(answer.title.replace(' and ', ' '))],
  };
}

const stats = ({ metric = '', periods = [] }: Answer): Block[] => {
  const series = dataset.metrics[metric];
  return (series?.rows ?? [])
    .filter(isPublished)
    .filter((row) => periods.includes(row.period))
    .map(({ period, value, status }) => ({
      type: 'stat',
      label: series?.name ?? '',
      value,
      unit: series?.unit ?? '',
      period,
      status,
    }));
};

/** A calculation states the change, and the percentage when there is one. */
function toBlocks({ type, text }: AnswerLine): Block[] {
  if (type !== 'Calculation') return [{ type: 'text', label: type, text }];
  return [...text.matchAll(/([\d,]+\.\d\d)( \S+|%)/g)].map(([, value = '', unit = '']) => ({
    type: 'calc',
    label: type,
    text,
    value: Number(value.replaceAll(',', '')),
    unit: unit.trim(),
  }));
}
