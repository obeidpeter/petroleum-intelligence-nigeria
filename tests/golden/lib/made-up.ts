// Made-up figures and a correct response, for testing the grader.
import type { Facts } from './facts.ts';
import type { Expectation, GoldenCase, GradedResponse } from './types.ts';

/** March 2025 is not published. */
export const makeFacts = (): Facts => ({
  measures: {
    oil: {
      unit: 'kb/d',
      quantity: 'rate',
      values: new Map([
        ['2024-12', 90],
        ['2025-01', 160],
        ['2025-02', 200],
        ['2025-04', 100],
        ['2025-05', 300],
      ]),
    },
    gas: {
      unit: 'MMSCF',
      quantity: 'volume',
      values: new Map([
        ['2025-01', 50],
        ['2025-02', 70],
      ]),
    },
  },
  file: () => ({ name: 'Shop', costs: [{ low: 3 }, { low: 7 }] }),
});

export const makeCase = (expect: Expectation, id = 'points-001'): GoldenCase => ({
  id,
  question: 'What was oil production in February 2025?',
  status: 'active',
  origin: 'persona',
  expect,
});

/** The oil figure for February 2025, with parts replaced. */
export const makeResponse = ({
  query,
  ...changes
}: Partial<Omit<GradedResponse, 'query'>> & {
  query?: Partial<GradedResponse['query']>;
} = {}): GradedResponse => ({
  kind: 'answer',
  title: 'Oil production',
  interpretation: 'Oil production in February 2025',
  blocks: [{ type: 'stat', label: 'Oil', value: 200, unit: 'kb/d', period: '2025-02' }],
  citations: [{ id: 'oil-report', title: 'Oil report' }],
  links: [],
  ...changes,
  query: {
    intent: 'series',
    operation: 'point',
    measures: ['oil'],
    periods: ['2025-02'],
    entities: [],
    ...query,
  },
});
