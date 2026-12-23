import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { kinds, type Expectation, type GoldenCase } from './types.ts';

export interface Category {
  name: string;
  cases: GoldenCase[];
}

const caseKeys = 'id question now status pendingOn flips origin expect note'.split(' ');
const expectKeys: (keyof Expectation)[] = [
  'kind',
  'intent',
  'operation',
  'measures',
  'periods',
  'entities',
  'notEntities',
  'values',
  'topic',
  'cites',
  'mentions',
  'avoids',
  'options',
];

/** Reads every case file in the folder. Skips thresholds.json and names that start with "_". */
export function loadCases(folder: string): Category[] {
  const categories = readdirSync(folder)
    .filter((file) => file.endsWith('.json') && !file.startsWith('_') && file !== 'thresholds.json')
    .sort()
    .map((file) => ({
      name: file.slice(0, -5),
      cases: JSON.parse(readFileSync(join(folder, file), 'utf8')) as GoldenCase[],
    }));
  const problems = categories.flatMap(checkCategory);
  if (problems.length) throw new Error(`Broken golden cases:\n  ${problems.join('\n  ')}`);
  return categories;
}

/** A misspelt key would otherwise switch a check off without a word. */
function checkCategory({ name, cases }: Category): string[] {
  if (!Array.isArray(cases)) return [`${name}.json is not a list`];
  const seen = new Set<string>();
  return cases.flatMap((item, index) => {
    const problems: string[] = [];
    const check = (valid: boolean, problem: string) => {
      if (!valid) problems.push(`${name}.json, ${item.id ?? `case ${index + 1}`}: ${problem}`);
    };
    check(new RegExp(`^${name}-\\d{3,}$`).test(item.id), `the id must be "${name}-" and a number`);
    check(!seen.has(item.id), 'the id appears twice');
    seen.add(item.id);
    check(Boolean(item.question?.trim()) && item.question.length <= 420, '1 to 420 characters');
    check(item.status === 'active' || item.status === 'pending', `status "${item.status}"`);
    check((item.status === 'pending') === Boolean(item.pendingOn), 'pending needs pendingOn');
    check(item.now === undefined || /^\d{4}-\d{2}-\d{2}$/.test(item.now), `now "${item.now}"`);
    for (const key of Object.keys(item)) check(caseKeys.includes(key), `unknown key "${key}"`);
    for (const key of Object.keys(item.expect ?? {}))
      check((expectKeys as string[]).includes(key), `unknown key "expect.${key}"`);
    const expected = [item.expect?.kind ?? []].flat();
    check(expected.length > 0, 'no expected kind');
    for (const kind of expected) check(kinds.includes(kind), `unknown kind "${kind}"`);
    return problems;
  });
}
