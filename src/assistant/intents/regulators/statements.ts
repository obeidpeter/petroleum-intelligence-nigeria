// Single questions about bodies that have one answer. The first that fits and leaves no word out
// replies. The bodies stand in the words as their ids.
import type { Cue } from '../subject-words.ts';

export interface Statement extends Cue {
  title: string;
  reading: string;
  /** Addresses for respond/quote.ts. */
  from: string;
  /** For an answer that is about a law or a term rather than what a body does. */
  intent?: 'content' | 'glossary';
}

/** One of these has to be there: "what is DPR" and "the DPR licence" ask for something else. */
const following =
  'replace take took taken succeed successor exist still new old name former formerly before happen become became now merge scrap';
const took = {
  reading: 'Which body took over from which.',
  knows: 'over dey call work issue give licence permit after petroleum fund',
};

export const statements: readonly Statement[] = [
  {
    ...took,
    title: 'NUPRC and NMDPRA took over from DPR, so renew with the one for your work',
    from: 'term/dpr term/service-permit',
    intent: 'glossary',
    asks: ['dpr', 'renew renewal expire'],
    knows: `${took.knows} oil gas servicing`,
  },
  {
    ...took,
    title: 'The Nigeria Revenue Service (NRS) replaced FIRS',
    from: 'term/nigeria-revenue-service',
    asks: ['firs', following],
  },
  {
    ...took,
    title: 'NMDPRA took over from PPPRA and the Petroleum Equalisation Fund',
    from: 'term/nmdpra term/pppra',
    intent: 'glossary',
    asks: ['pppra equalisation equalization', following],
  },
  {
    ...took,
    title: 'NUPRC and NMDPRA took over from DPR',
    from: 'term/dpr',
    intent: 'glossary',
    asks: ['dpr nuprc nmdpra', following],
    test: /\bdpr\b|\bbefore( (nuprc|nmdpra)\b|$)|\b(former\w*|old name of)\b/,
  },
  {
    title: 'The Petroleum Industry Act set up NUPRC and NMDPRA, and began on 16 August 2021',
    reading: 'When and by which law the regulators were set up.',
    from: 'pia-overview/0 pia-overview/2',
    asks: [
      'nuprc nmdpra',
      'when law act year who',
      'create establish set found form start begin began',
    ],
    knows: 'up date',
  },
  {
    title: 'The Government owns all shares of NNPC Limited',
    reading: 'Who owns NNPC Limited.',
    from: 'pia-nnpc-limited/0-1',
    asks: ['nnpc', 'own owner shareholder share private privatise government'],
    test: /^(who|is|are|do|does|na|nnpc)\b/,
    knows: 'hold public state company limited',
    intent: 'content',
  },
  {
    title: 'NBS publishes monthly surveys of fuel and cooking gas prices',
    reading: 'Who publishes prices of fuel and cooking gas.',
    from: 'term/nbs about-reuse/3 sources/nbs-petrol-price-watch sources/nbs-diesel-price-watch sources/nbs-kerosene-price-watch sources/nbs-lpg',
    asks: [
      'publish release compile survey',
      'price',
      'petrol pms fuel diesel kerosene cooking lpg',
    ],
    test: /who|body|agency/,
    knows: 'monthly pump retail gas data figure',
  },
  {
    title: 'NMDPRA receives and investigates complaints from fuel and gas customers',
    reading: 'Where to complain about a seller of fuel or gas.',
    from: 'pia-consumer-protection/2-3 sources/nmdpra',
    asks: [
      'complain complaint report',
      'fuel petrol diesel kerosene gas cooking lpg station filling pump price quality seller marketer',
    ],
    test: /\b(who|where|how|which)\b/,
    knows: 'about against make bad fake short bought sold high water not no',
  },
  {
    title: 'Every business route on this site lists registration with CAC',
    reading: 'Whether a business here needs CAC registration.',
    from: 'term/cac route/filling-station/company-registration',
    asks: ['cac', 'need must compulsory necessary require'],
    test: /\bneed\b|must|compulsory|necessary|require/,
    knows: 'register registration business company before start any first oil gas',
  },
  {
    title: 'The law on personal data is the Nigeria Data Protection Act, and NDPC enforces it',
    reading: 'Which law applies to the personal data of customers.',
    from: 'route/gas-logistics-software/data-protection',
    asks: [
      'law act rule',
      'customer personal people',
      'data name number address record information',
    ],
    test: /^(?!.*\bcontact)/,
    knows:
      'if app website keep collect store hold phone email gas fuel delivery business company follow apply',
  },
];
