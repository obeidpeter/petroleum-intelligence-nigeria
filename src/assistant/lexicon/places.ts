// Places that are not records in data/: parts of Nigeria that are neither a state nor a zone, and
// other countries. An answer about Nigeria is wrong for all of them.

/** Other ways to write the name of a state, beside those in data/states.json. */
export const stateForms: Readonly<Record<string, readonly string[]>> = {
  'cross-river': ['cross rivers'],
  rivers: ['river state'],
};

/** The nine states that the Niger Delta Development Commission serves. */
export const regions = [
  {
    id: 'niger-delta',
    names: ['niger delta', 'niger delta region', 'niger delta states'],
    states: [
      'abia',
      'akwa-ibom',
      'bayelsa',
      'cross-river',
      'delta',
      'edo',
      'imo',
      'ondo',
      'rivers',
    ],
  },
] as const;

/** Names of states that are ordinary words as well. */
export const ambiguousStates: ReadonlySet<string> = new Set(['delta', 'plateau', 'rivers']);

/** By id, with every name people use. The id itself is one of them. */
export const otherCountries: Readonly<Record<string, readonly string[]>> = {
  africa: ['west africa', 'sub saharan africa'],
  algeria: [],
  angola: [],
  'benin-republic': ['republic of benin'],
  brazil: [],
  cameroon: [],
  canada: [],
  chad: [],
  china: [],
  congo: ['congo brazzaville', 'dr congo'],
  egypt: [],
  'equatorial-guinea': [],
  europe: ['european union'],
  france: [],
  gabon: [],
  germany: [],
  ghana: [],
  guyana: [],
  india: [],
  indonesia: [],
  iran: [],
  iraq: [],
  italy: [],
  'ivory-coast': ['cote divoire'],
  kenya: [],
  kuwait: [],
  libya: [],
  malaysia: [],
  mexico: [],
  mozambique: [],
  namibia: [],
  netherlands: ['holland'],
  'niger-republic': ['republic of niger'],
  norway: [],
  qatar: [],
  russia: [],
  'saudi-arabia': ['saudi'],
  senegal: [],
  'south-africa': [],
  spain: [],
  sudan: ['south sudan'],
  tanzania: [],
  togo: [],
  turkey: [],
  uae: ['united arab emirates', 'emirates'],
  uganda: [],
  'united-kingdom': ['uk', 'great britain', 'britain', 'england'],
  'united-states': ['usa', 'america', 'united states of america'],
  venezuela: [],
};

/** Every word of their names. */
export const countryWords: ReadonlySet<string> = new Set(
  Object.entries(otherCountries).flatMap(([id, names]) => [id, ...names].join(' ').split(/[- ]/)),
);
