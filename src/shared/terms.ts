import type { SourceTerms } from './types.ts';

/**
 * What the terms of a source mean for a reader. The file of the source keeps the full finding, with
 * the pages that were read. That is a note for whoever checks it again.
 */
export function describeTerms(terms: SourceTerms): string {
  const { policy, licence, attribution } = terms;
  switch (terms.status) {
    case 'open-licence':
      // The credit that a publisher asks for often names the licence already.
      return `Open licence${licence && !attribution.includes(licence) ? `: ${licence}` : ''}. Credit: ${sentence(attribution)}`;
    case 'stated':
      return `The publisher states: “${sentence(terms.statement)}”`;
    case 'restricted':
      return 'The publisher restricts reuse. This site links to the source and shows no figures from it.';
    case 'not-found':
      return policy === 'aggregates'
        ? 'No reuse terms were found on the publisher’s website. This site shows totals, averages and shares from it, and describes the rest in its own words.'
        : 'No reuse terms were found on the publisher’s website. This site links to the source and shows no figures from it.';
    case 'not-applicable':
      // A law sets amounts and days, which a page may state. Tables of figures are another matter.
      return 'This site links to the source and describes it in its own words. It repeats no table and no series of figures from it.';
  }
}

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
