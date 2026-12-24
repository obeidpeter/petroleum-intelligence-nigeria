// What people call things in everyday speech, by the site link of the record that they mean. The
// records in data/ hold the names that documents use, and the assistant reads those. These words
// are for the site search alone: a search that finds a little too much does no harm. The search
// reads a plural like its singular. Of two records with one word, the first in this list comes first.
export const everydayWords: Readonly<Record<string, readonly string[]>> = {
  // "Light" is electricity, and NEPA and PHCN are old names of the company that sold it.
  'map/power': ['light', 'NEPA', 'PHCN', 'electricity', 'power supply', 'power plants', 'GenCo'],
  'explore/gas-to-power': ['light', 'NEPA', 'PHCN', 'electricity', 'gas for light'],
  'glossary/bonny-light': ['light'],

  'glossary/petrol': ['fuel', 'premium'],
  'glossary/diesel': ['generator fuel'],
  'glossary/natural-gas': ['gas'],
  'glossary/subsidy': ['fuel subsidy removal'],
  'glossary/crude-theft': ['kpo fire', 'kpofire', 'illegal refining', 'bush refinery'],
  'glossary/bridging': ['equalisation', 'equalization'],
  'glossary/nmdpra': ['petroleum regulator', 'downstream regulator'],
  // Two regulators issue a service permit, and this section tells which one a company needs.
  'guide/pia-service-permits': ['service permit', 'oil and gas service permit', 'OGISP', 'MDOGISP'],
  'glossary/service-permit': ['DPR licence', 'NUPRC licence', 'oil service licence'],

  'explore/combined': ['oil'],
  'explore/petrol-supply': ['fuel', 'fuel scarcity'],
  'explore/petrol-stock-days': ['fuel queue'],

  'map/refinery': ['refinery list', 'refineries in Nigeria'],
  'map/depot': ['tank farm', 'cooking gas depot'],
  'map/cng': ['CNG station'],
  'map/terminal': ['oil terminals'],

  'fees/cac-fees-2025': [
    'company registration',
    'register a company',
    'registering a company',
    'business registration',
    'register a business',
  ],

  'business/filling-station': [
    'petrol station licence',
    'petrol licence',
    'fuel licence',
    'diesel licence',
    'AGO licence',
    'kerosene licence',
    'filling station licence',
    'mega station',
    'station',
    'gas station',
  ],
  'business/lpg-refilling-plant': [
    'gas plant',
    'gas plant licence',
    'cooking gas plant licence',
    'gas station licence',
    'gas station',
  ],
  'business/lpg-distribution': [
    'cooking gas licence',
    'gas shop',
    'gas cylinder business',
    'cylinder business',
    'gas retail',
    'LPG licence',
  ],
  'business/lubricants-distribution': ['engine oil licence', 'lubricant licence'],
  'business/petroleum-haulage': ['tanker licence', 'truck licence', 'fuel tanker', 'petrol tanker'],
  'business/cng-refuelling': [
    'CNG licence',
    'CNG kit',
    'CNG conversion licence',
    'CNG station',
    'station',
  ],
  'business/upstream-service-company': ['oil servicing licence', 'contractor registration'],
};

/**
 * What the search says when it takes a word in its everyday meaning, for the words that a reader can
 * have meant otherwise, or that a result does not explain. In small letters.
 */
export const everydayMeanings: Readonly<Record<string, string>> = {
  light:
    'In everyday speech “light” is electricity, so the power supply comes first. Bonny Light is a grade of crude oil.',
  nepa: 'NEPA is an old name for the electricity company. These results are about the power supply.',
  phcn: 'PHCN is an old name for the electricity company. These results are about the power supply.',
};
