// What the label of a sector means, and who regulates it. The labels follow the definitions in the
// Petroleum Industry Act, and several differ from what people say. The texts are taken from the
// guide ("guide/methods-map") and from the terms of the glossary, which cite the sections.
import type { Entity } from '../../../shared/types.ts';

type Sector = Entity.Asset['sector'];

export interface SectorWords {
  /** What the label means for a facility of this kind. */
  meaning: string;
  /** The page with the definition. */
  term: string;
  /** Left out where the regulator of the sector is not one of the two that the Act sets up. */
  regulator?: { name: string; to: string };
}

const commission = { name: 'NUPRC', to: 'guide/pia-commission' };
const authority = { name: 'NMDPRA', to: 'guide/pia-authority' };

const general: Record<Sector, SectorWords> = {
  Upstream: {
    meaning:
      'In the Act this is exploration and production, up to the point where the output is measured.',
    term: 'glossary/upstream',
    regulator: commission,
  },
  Midstream: {
    meaning:
      'In the Act this is the processing, transport and storage of oil and gas, between the field and the sale of products.',
    term: 'glossary/midstream',
    regulator: authority,
  },
  Downstream: {
    meaning: 'In the Act this is the distribution and sale of products and gas to customers.',
    term: 'glossary/downstream',
    regulator: authority,
  },
  Power: {
    meaning: 'This is a label of this site for power stations. It is no sector of the Act.',
    term: 'guide/methods-map',
  },
};

/** Kinds of facilities whose sector can surprise, by the layer of the map. */
const surprising: Partial<Record<Sector, Readonly<Record<string, string>>>> = {
  Upstream: {
    terminal:
      'The Act puts export terminals in the midstream. A vessel that produces oil, or stores crude oil inside a licence area, is upstream.',
  },
  Midstream: {
    refinery:
      'People often call a refinery downstream. The Act puts it here, beside gas plants, main pipelines and export terminals. Its downstream is the distribution and sale of products.',
    terminal:
      'The Act puts export terminals here and not in the upstream. NUPRC, the upstream regulator, still monitors and regulates how crude oil export terminals operate.',
  },
  Downstream: {
    depot: 'The Act splits tank farms by their use. Those for distribution are downstream.',
    cng: 'In the Act this is the distribution and sale of gas to customers, with refuelling stations and city gates. A plant that compresses gas for other stations mostly points here too, but the Act does not settle it.',
  },
};

export const sectorWords = (sector: Sector, layer: string): SectorWords => ({
  ...general[sector],
  meaning: surprising[sector]?.[layer] ?? general[sector].meaning,
});
