// Places that are not records in data/: parts of Nigeria that are neither a state nor a zone, and
// other countries. An answer about Nigeria is wrong for all of them.

/** Other ways to write the name of a state, beside those in data/states.json. */
export const stateForms: Readonly<Record<string, readonly string[]>> = {
  'cross-river': ['cross rivers'],
  rivers: ['river state'],
};

/** The nine states that the Niger Delta Development Commission serves. */
const nigerDelta = [
  'abia',
  'akwa-ibom',
  'bayelsa',
  'cross-river',
  'delta',
  'edo',
  'imo',
  'ondo',
  'rivers',
];

const halfOf = (name: string) => [
  `the ${name}`,
  `${name} of nigeria`,
  `${name} of the country`,
  `${name}ern`,
  `${name}ern nigeria`,
  `${name}ern states`,
  `${name}ern part of nigeria`,
  `${name}ern part`,
];

/** Each with its states, or with the start of the zones it is made of. */
export const regions: readonly {
  id: string;
  names: readonly string[];
  states?: readonly string[];
  zones?: string;
}[] = [
  {
    id: 'niger-delta',
    names: [
      'niger delta',
      'nigeria delta',
      'niger delta region',
      'niger delta states',
      'the delta',
      'the delta region',
      'ogoniland',
      'ogoni land',
    ],
    states: nigerDelta,
  },
  { id: 'north', names: halfOf('north'), zones: 'north-' },
  { id: 'south', names: halfOf('south'), zones: 'south-' },
];

/** Names of states that are ordinary words as well. */
export const ambiguousStates: ReadonlySet<string> = new Set(['delta', 'plateau', 'rivers']);

/** The same for towns. */
export const ambiguousTowns: ReadonlySet<string> = new Set(['brass', 'ph']);

/**
 * By id, with every name people use, and what its people and products are called. The id itself is
 * a name too. "Niger" and "Benin" are places in Nigeria as well, see taggers/places.
 */
export const otherCountries: Readonly<Record<string, readonly string[]>> = {
  africa: ['african', 'west africa', 'west african', 'sub saharan africa', 'east africa'],
  algeria: ['algerian'],
  angola: ['angolan'],
  argentina: [],
  asia: ['asian'],
  australia: ['australian'],
  azerbaijan: [],
  bahrain: [],
  bangladesh: [],
  belgium: ['belgian'],
  'benin-republic': ['republic of benin', 'beninese', 'cotonou'],
  brazil: ['brazilian'],
  'burkina-faso': [],
  cameroon: ['cameroonian'],
  canada: ['canadian'],
  chad: ['chadian', 'republic of chad'],
  china: ['chinese'],
  colombia: ['colombian'],
  congo: ['congo brazzaville', 'dr congo', 'congolese'],
  denmark: ['danish'],
  egypt: ['egyptian'],
  'equatorial-guinea': [],
  ethiopia: ['ethiopian'],
  europe: ['european union', 'european', 'eu'],
  france: ['french'],
  gabon: ['gabonese'],
  gambia: ['the gambia'],
  germany: ['german'],
  ghana: ['ghanaian'],
  guinea: ['guinea bissau', 'guinea conakry'],
  guyana: [],
  india: ['indian'],
  indonesia: ['indonesian'],
  iran: ['iranian'],
  iraq: ['iraqi'],
  italy: ['italian'],
  'ivory-coast': ['cote divoire', 'ivorian'],
  japan: ['japanese'],
  kazakhstan: [],
  kenya: ['kenyan'],
  kuwait: ['kuwaiti'],
  liberia: ['liberian'],
  libya: ['libyan'],
  malaysia: ['malaysian'],
  mali: ['malian'],
  mexico: ['mexican'],
  morocco: ['moroccan'],
  mozambique: [],
  namibia: ['namibian'],
  netherlands: ['holland', 'dutch'],
  'niger-republic': ['republic of niger', 'nigerien', 'nigeriens'],
  norway: ['norwegian'],
  oman: ['omani'],
  pakistan: [],
  portugal: ['portuguese'],
  qatar: ['qatari'],
  russia: ['russian'],
  rwanda: [],
  'saudi-arabia': ['saudi', 'saudi arabian'],
  senegal: ['senegalese'],
  'sierra-leone': [],
  singapore: [],
  'south-africa': ['south african'],
  'south-america': ['latin america'],
  'south-korea': ['korea', 'korean'],
  spain: ['spanish'],
  sudan: ['south sudan', 'sudanese'],
  switzerland: ['swiss'],
  tanzania: ['tanzanian'],
  togo: ['togolese'],
  trinidad: ['trinidad and tobago'],
  tunisia: ['tunisian'],
  turkey: ['turkish'],
  uae: ['united arab emirates', 'emirates', 'dubai', 'abu dhabi'],
  uganda: ['ugandan'],
  ukraine: ['ukrainian'],
  'united-kingdom': ['uk', 'great britain', 'britain', 'england', 'british'],
  'united-states': ['usa', 'america', 'united states of america', 'american'],
  venezuela: ['venezuelan'],
  zambia: ['zambian'],
};

/** Every word of their names. */
export const countryWords: ReadonlySet<string> = new Set(
  Object.entries(otherCountries).flatMap(([id, names]) => [id, ...names].join(' ').split(/[- ]/)),
);
