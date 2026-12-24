// Which of the six lines a measure has in a chart: the same on every page. tokens.css holds the
// colours. More than six do not stay apart for readers who are colour-blind.

export type LineNumber = 1 | 2 | 3 | 4 | 5 | 6;

/** Every measure stands in one of these rows, by its id. */
export const measuresOfLine: Record<LineNumber, readonly string[]> = {
  1: ['combined', 'price-crude', 'gas-supply', 'gas-shrinkage', 'diesel-supply', 'rigs-total'],
  2: [
    ...['crude', 'gas-field-use', 'gas-nonassociated', 'gas-to-commercial', 'rigs-moving'],
    ...['petrol-imports', 'diesel-imports', 'diesel-stock-days', 'lpg-imports'],
  ],
  3: [
    ...['gas', 'gas-associated', 'gas-to-power', 'rigs-standby'],
    ...['diesel-consumption', 'lpg-supply', 'lpg-stock-days'],
  ],
  4: [
    ...['crude-cbn', 'gas-flared', 'gas-flared-share', 'gas-to-industry', 'rigs-stacked'],
    ...['petrol-supply', 'petrol-stock-days'],
  ],
  5: [
    ...['condensate', 'condensate-share', 'gas-exports', 'rigs-active', 'petrol-consumption'],
    ...['aviation-fuel-supply', 'aviation-fuel-stock-days'],
  ],
  6: [
    ...['crude-to-refineries', 'domestic', 'domestic-share', 'gas-utilised', 'gas-utilised-share'],
    ...['petrol-supply-domestic', 'diesel-supply-domestic', 'lpg-supply-domestic'],
    'aviation-fuel-consumption',
  ],
};
const lineNumbers = Object.keys(measuresOfLine).map(Number) as LineNumber[];

const lineOfMeasure = new Map(
  lineNumbers.flatMap((line) => measuresOfLine[line].map((id) => [id, line] as const)),
);

/** The line of a measure, by its id. One that is not listed has the first line. */
export const lineOf = (measure: string): LineNumber => lineOfMeasure.get(measure) ?? 1;

/**
 * The lines of the measures of one chart, in their order. When two would have the same line, the
 * later one takes the next number that is free.
 */
export function linesOf(measures: readonly string[]): LineNumber[] {
  const taken = new Set<LineNumber>();
  return measures.map((measure) => {
    const own = lineOf(measure);
    const inTurn = lineNumbers.map((_, step) => (((own - 1 + step) % 6) + 1) as LineNumber);
    const line = inTurn.find((number) => !taken.has(number)) ?? own;
    taken.add(line);
    return line;
  });
}

/** Gives an SVG element or its parent the colour of a line. Draw with currentColor. */
export const lineClass = (line: LineNumber): string => `line-key-${line}`;
