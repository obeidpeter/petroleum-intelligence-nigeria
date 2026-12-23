// Everything an intent needs to get from a measure to a figure.
export * from './calculate.ts';
export { collect } from './collect.ts';
export { overall } from './groups.ts';
export { describeAbsence, monthsAskedFor, whyAbsent, type Absence } from './months.ts';
export { compositionsOf, isPartOf, wholeOf, type Composition, type Whole } from './parts.ts';
export { viewIn } from './units.ts';
export { viewOf } from './view.ts';
