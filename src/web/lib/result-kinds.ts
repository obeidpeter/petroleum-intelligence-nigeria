/** What the site search finds, in the words of a reader, and the title of a list of them. */
export const resultKinds = {
  Page: 'Pages',
  Figure: 'Figures',
  Table: 'Tables',
  Term: 'Terms',
  Place: 'Places',
  State: 'States',
  'Map layer': 'Map layers',
  'Business route': 'Business routes',
  Fee: 'Fees',
  Guide: 'Guide',
  Date: 'Dates',
  'Licensing block': 'Licensing blocks',
  Source: 'Sources',
  'About this site': 'About this site',
  /** A subject that readers look for and that this site does not cover. It is no page. */
  'Not on this site': 'Not on this site',
} as const;

export type ResultKind = keyof typeof resultKinds;

export const isResultKind = (text: string): text is ResultKind => Object.hasOwn(resultKinds, text);
