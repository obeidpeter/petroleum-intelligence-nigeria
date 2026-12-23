import type { Category } from './cases.ts';
import type { Facts } from './facts.ts';
import { grade } from './grade.ts';
import type { GoldenCase, GradedResponse } from './types.ts';

export interface Result {
  category: string;
  item: GoldenCase;
  problems: string[];
  silentWrong: boolean;
}

export interface Report {
  /** One result for each active case. */
  results: Result[];
  /** The number of pending cases by category. */
  pending: Map<string, number>;
  /** Cases whose expectation cannot be worked out from data/. */
  broken: string[];
  /** Cases about figures that this assistant is not asked about. They are not graded. */
  leftOut: string[];
}

export interface Thresholds {
  /** Guards against passing because the case files were not found. */
  minimumCases: number;
  /** The share of active cases that must be correct, from 0 to 1. */
  minimumAccuracy: number;
  /** Null sets no limit. */
  maximumSilentWrong: number | null;
}

export type Ask = (question: string, now: string) => GradedResponse;

/** Which questions to ask. Both are lists such as "points,derived", and both have to fit. */
export interface Selection {
  files?: string | undefined;
  /** The intents that own the questions, see ownerOf(). */
  intents?: string | undefined;
}

/**
 * The intent that a case belongs to: the first one it expects. So every case has one owner, also
 * when several intents may answer it. A case that names no intent, such as one about a subject the
 * site does not cover, belongs to "none".
 */
export const ownerOf = ({ expect }: GoldenCase): string =>
  [expect.intent ?? 'none'].flat()[0] ?? 'none';

const namesIn = (list: string) => list.split(',').map((name) => name.trim());

/** Without a selection, every category stays. */
export function onlyCategories(categories: Category[], only: Selection = {}): Category[] {
  const files = only.files
    ? namesIn(only.files).map((name) => {
        const category = categories.find((item) => item.name === name);
        if (!category) throw new Error(`There is no file ${name}.json with golden questions`);
        return category;
      })
    : categories;
  if (!only.intents) return files;
  const intents = namesIn(only.intents);
  const unknown = intents.find(
    (name) => !categories.some(({ cases }) => cases.some((item) => ownerOf(item) === name)),
  );
  if (unknown) throw new Error(`No golden question belongs to the intent "${unknown}"`);
  return files
    .map(({ name, cases }) => ({
      name,
      cases: cases.filter((item) => intents.includes(ownerOf(item))),
    }))
    .filter(({ cases }) => cases.length);
}

export const defaultNow = '2026-12-23';

/**
 * `facts` holds the figures that the assistant is asked about, and `everything` all of data/. A case
 * that only `everything` can answer is left out.
 */
export function runCases(
  categories: Category[],
  ask: Ask,
  facts: Facts,
  everything: Facts = facts,
): Report {
  const report: Report = { results: [], pending: new Map(), broken: [], leftOut: [] };
  for (const { name: category, cases } of categories) {
    const active = cases.filter((item) => item.status === 'active');
    report.pending.set(category, cases.length - active.length);
    for (const item of active) {
      let response: GradedResponse;
      try {
        response = ask(item.question, item.now ?? defaultNow);
      } catch (error) {
        const problems = [`the assistant threw: ${(error as Error).message}`];
        report.results.push({ category, item, problems, silentWrong: false });
        continue;
      }
      try {
        report.results.push({ category, item, ...grade(item, response, facts) });
      } catch {
        try {
          grade(item, response, everything);
          report.leftOut.push(item.id);
        } catch (error) {
          report.broken.push(`${item.id}: ${(error as Error).message}`);
        }
      }
    }
  }
  return report;
}

const correct = (results: Result[]) => results.filter((result) => !result.problems.length).length;
const accuracy = (results: Result[]) => (results.length ? correct(results) / results.length : 1);
const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

/** `show` is "all" or a category, and lists every wrong answer in it. */
export function describeReport({ results, pending, leftOut }: Report, show?: string): string {
  if (!results.length) return 'No active golden cases.';
  const row = (name: string, own: Result[], waiting: number) =>
    name.padEnd(22) +
    `${correct(own)}/${own.length}`.padStart(9) +
    (own.length ? percent(accuracy(own)) : '-').padStart(9) +
    String(own.filter((result) => result.silentWrong).length).padStart(14) +
    String(waiting).padStart(9);
  const describe = (result: Result) =>
    `  ${result.item.id}  ${result.item.question}\n      ${result.problems.join('; ')}`;
  const silent = results.filter((result) => result.silentWrong);
  const wrong = results.filter(
    (result) => result.problems.length && (show === 'all' || show === result.category),
  );
  return [
    'Category'.padEnd(22) + 'Correct'.padStart(18) + 'Silent wrong'.padStart(14) + '  Pending',
    ...[...pending].map(([name, waiting]) =>
      row(
        name,
        results.filter((result) => result.category === name),
        waiting,
      ),
    ),
    row(
      'All',
      results,
      [...pending.values()].reduce((a, b) => a + b, 0),
    ),
    ...(leftOut.length ? [`Left out, because they need other figures: ${leftOut.length}`] : []),
    '',
    `Silent wrong answers: ${silent.length}`,
    ...silent.map(describe),
    ...(show ? ['', `Wrong answers (${show}): ${wrong.length}`, ...wrong.map(describe)] : []),
  ].join('\n');
}

/** Lists each threshold the report misses. */
export function missedThresholds({ results }: Report, thresholds: Thresholds): string[] {
  const { minimumCases, minimumAccuracy, maximumSilentWrong } = thresholds;
  if (
    ![minimumCases, minimumAccuracy].every(Number.isFinite) ||
    (maximumSilentWrong !== null && !Number.isFinite(maximumSilentWrong))
  )
    throw new Error('thresholds.json needs minimumCases, minimumAccuracy and maximumSilentWrong');
  const silent = results.filter((result) => result.silentWrong).length;
  const missed: string[] = [];
  if (results.length < minimumCases)
    missed.push(`${results.length} active cases, and at least ${minimumCases} are required`);
  if (accuracy(results) < minimumAccuracy)
    missed.push(
      `accuracy ${percent(accuracy(results))}, and at least ${percent(minimumAccuracy)} is required`,
    );
  if (maximumSilentWrong !== null && silent > maximumSilentWrong)
    missed.push(`${silent} silent wrong answers, and at most ${maximumSilentWrong} are allowed`);
  return missed;
}
