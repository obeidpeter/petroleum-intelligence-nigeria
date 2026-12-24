// The bodies that the site can say something about: what each one does, what it does not do, and how
// to register with it. The addresses are those of respond/quote.ts, and a test checks them all.
import type { Body, Context } from '../../contract.ts';
import { unique } from '../../../shared/unique.ts';

export interface Role {
  /** Completes a sentence that starts with the name, for a body without a definition. */
  does?: string;
  /** Texts for "what does it do", after the definition of the term when there is one. */
  from?: string;
  /** What the letters stand for, when it is not the name of the body. */
  stands?: string;
  /** Completes "NUPRC does not ...". */
  not?: readonly [does: string, from: string];
  /** The first line and the texts for "how do I register with it". */
  register?: readonly [title: string, from: string];
}

export const service = 'route/upstream-service-company';
/** What needs a licence. The summary names the regulator, and the paragraphs say what for. */
export const licensed = 'pia-midstream-downstream-licences';

export const roles: Readonly<Record<string, Role>> = {
  nuprc: {
    from: 'pia-commission/1',
    not: ['regulate midstream and downstream operations', 'pia-commission/0'],
    register: [
      'NUPRC issues service permits (OGISP), and the Minister of Petroleum grants the main upstream licences',
      `${service}/upstream-service-permit pia-minister/1`,
    ],
  },
  nmdpra: {
    from: 'pia-authority/1',
    not: ['regulate exploration and production', 'pia-authority/0'],
    register: [
      'Which NMDPRA licence you need depends on what you do',
      `${licensed}/0-1 +route/filling-station/licence-to-operate +route/lpg-distribution/lpg-category-d`,
    ],
  },
  nnpc: {
    stands: 'Nigerian National Petroleum Company',
    from: 'pia-nnpc-limited/2',
    not: ['regulate the industry', 'term/nnpc pia-overview/2'],
  },
  mpr: { from: 'pia-minister/0-1' },
  ncdmb: {
    from: 'pia-nigerian-content/1',
    register: [
      'Register with NCDMB through NOGIC JQS',
      `${service}/nogic-jqs ${service}/equipment-certificate`,
    ],
  },
  nosdra: {},
  neiti: {},
  cbn: {},
  nbs: {},
  nrs: {
    from: 'pia-taxes-and-royalties/5',
  },
  dpr: {},
  pppra: {},
  cac: {
    does: 'registers companies and business names',
    from: 'term/cac',
    register: [
      'Register a company with the Corporate Affairs Commission (CAC)',
      'route/filling-station/company-registration term/cac',
    ],
  },
  ndpc: {
    does: 'registers organisations of major importance under the Nigeria Data Protection Act',
    from: 'route/gas-logistics-software/data-protection',
    register: [
      'Register with the Data Protection Commission (NDPC) at one of three levels',
      'fees/ndpc-registration-2024/0-2 route/lpg-distribution/data-protection',
    ],
  },
  son: {
    does: 'gives the marks that lubricants and other products need',
    from: 'route/lubricants-distribution/product-marks',
  },
  frsc: {
    does: 'certifies the safety of transport fleets and checks tankers at depots',
    from: 'route/petroleum-haulage/frsc-fleet-safety route/petroleum-haulage/safe-to-load',
  },
  naddc: {
    does: 'accredits workshops that convert vehicles to CNG',
    from: 'route/cng-refuelling/workshop-accreditation',
  },
};

/** The name in a sentence. */
export const shortName = ({ id }: Body): string =>
  id === 'mpr' ? 'the petroleum ministry' : id.toUpperCase();

/** The ids of the bodies that a sentence of this module names. */
export const bodiesIn = (sentence: string): string[] =>
  unique(
    sentence
      .replace(/petroleum ministry|minist\w+ of petroleum/gi, 'MPR')
      .match(/\b[A-Z]{3,6}\b/g)
      ?.map((name) => name.toLowerCase())
      .filter((id) => Object.hasOwn(roles, id)),
  );

/**
 * What a body is and does, in one sentence: from the glossary, or from the table above. "What does
 * FRSC do for tankers?" also gets the sentence of the glossary that names them.
 */
export function sentenceAbout({ id, name, term }: Body, { data }: Context, asked = ''): string {
  const definition = data.glossary.find((item) => item.id === term)?.definition;
  const own = `The ${name} (${id.toUpperCase()}) ${roles[id]?.does}`;
  const [first = own, ...others] = definition?.split(/\.(?: |$)/) ?? [];
  const words = (/\bfor (.+)/.exec(asked)?.[1]?.match(/\w{5,}/g) ?? []).filter(
    (word) => !first.includes(word),
  );
  const more = others.find((sentence) => words.some((word) => sentence.includes(word)));
  return more ? `${first}. ${more}` : first;
}
