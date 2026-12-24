// A list in which the same value often stands several times in a row, written short: a page sends
// the statuses and the sources of many months to the browser.

/** Each value with how often in a row it stands. */
export type Runs<Value> = readonly (readonly [value: Value, times: number])[];

export function toRuns<Value extends string | null>(values: readonly Value[]): Runs<Value> {
  const runs: [Value, number][] = [];
  for (const value of values) {
    const run = runs.at(-1);
    if (run?.[0] === value) run[1]++;
    else runs.push([value, 1]);
  }
  return runs;
}

/** The whole list again. */
export const fromRuns = <Value>(runs: Runs<Value>): Value[] =>
  runs.flatMap(([value, times]) => Array.from({ length: times }, () => value));
