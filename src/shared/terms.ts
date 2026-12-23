import type { Entity } from './types.ts';

/**
 * What the terms of a source mean for a reader. The file of the source keeps the full finding, with
 * the pages that were read. That is a note for whoever checks it again.
 */
export function describeTerms({
  policy,
  status,
  statement,
  licence,
  attribution,
}: Entity.Source['terms']): string {
  switch (status) {
    case 'open-licence':
      // The credit that a publisher asks for often names the licence already.
      return `Open licence${licence && !attribution.includes(licence) ? `: ${licence}` : ''}. Credit: ${sentence(attribution)}`;
    case 'stated':
      return `The publisher states: “${sentence(statement)}”`;
    case 'restricted':
      return 'The publisher restricts reuse. This site links to the source and shows no figures from it.';
    case 'not-found':
      return policy === 'aggregates'
        ? 'No reuse terms were found on the publisher’s website. This site shows totals, averages and shares from it, and describes the rest in its own words.'
        : 'No reuse terms were found on the publisher’s website. This site links to the source and shows no figures from it.';
    case 'not-applicable':
      return 'This site links to the source and shows no figures from it.';
  }
}

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
