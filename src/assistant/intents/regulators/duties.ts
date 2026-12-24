// Who is responsible for what. Each line gives the answer, the texts of the site that say so, and
// the words for the activity. A test checks every line against data/.
//
// The words are written as in taggers/phrases.ts, with a comma between two ways to say it, and "*"
// for a word that also has a plural.
import { phraseList } from '../../taggers/phrases.ts';
import { licensed, service } from './roles.ts';

export interface Duty {
  /** The bodies that it names are those responsible, see bodiesIn(). */
  title: string;
  /** Addresses for respond/quote.ts. The first one says what the title says. */
  from: string;
  /** Further words that ask about this activity only, such as "collects" about a tax. */
  knows?: string | undefined;
}

/** Words that may stand with every activity and do not change which one is meant. */
export const trade =
  'oil gas petroleum crude product industry sector operation activity company business plant facility site seller dealer distributor distribution retailer retail shop outlet matter each';

const fuel = 'petrol|fuel|diesel|kerosene';
/** Said of a register or a round. "Who runs the depot" asks for its operator. */
const running = 'run manage organise conduct keep';
const pricing = 'set setting fix decide determine';

export const allDuties: readonly (readonly [
  title: string,
  from: string,
  says: string,
  knows?: string,
])[] = [
  [
    'NMDPRA licenses and regulates filling stations',
    'pia-fuel-supply-and-retail/4 +route/filling-station/licence-to-operate',
    `filling|feeling|service|${fuel} station*, ${fuel} filling station*`,
  ],
  [
    'NMDPRA licenses and regulates fuel depots',
    `${licensed}/1 ${licensed}`,
    `${fuel}|storage? depot*, tank farm*`,
  ],
  [
    'NMDPRA licenses cooking gas (LPG) sellers',
    'route/lpg-distribution/lpg-category-d',
    'cooking gas cylinder*?, lpg, gas cylinder*|shop*|seller*|retailer*|dealer*, category d',
    'sell',
  ],
  [
    'NMDPRA licenses LPG refilling plants',
    'route/lpg-refilling-plant/licence-to-establish',
    'lpg|gas refilling|filling|skid station*?, cooking gas refilling|filling|plant*, lpg plant*',
  ],
  [
    'NMDPRA regulates refineries, and the Minister of Petroleum issues the licence to establish one',
    'pia-licence-applications/0',
    'refinery|refineries|refining',
    'modular private',
  ],
  ['NMDPRA regulates main pipelines', 'term/midstream', 'pipeline*'],
  [
    'NMDPRA licenses gas processing, transport and distribution, and LNG and fertiliser plants',
    `${licensed}/0 ${licensed}`,
    'lng|petrochemicals|fertiliser, gas processing|plant*|distribution|transport|transmission|network*',
  ],
  [
    'NMDPRA licenses CNG refuelling stations',
    'route/cng-refuelling/station-licence-to-establish',
    'cng refuelling|refueling|filling|retail? station*',
  ],
  [
    'NADDC accredits CNG conversion workshops, and NMDPRA lists them under its service permits',
    'route/cng-refuelling/workshop-accreditation route/cng-refuelling/workshop-service-permit',
    'cng|vehicle? conversion workshop*|centre*, cng|vehicle conversion, cng vehicle conversion',
  ],
  [
    'NMDPRA approves petrol tankers, and FRSC certifies the safety of fleets',
    'route/petroleum-haulage/truck-approval route/petroleum-haulage/frsc-fleet-safety',
    `${fuel}? tanker* truck*|driver*?, ${fuel}|petroleum haulage|truck*|trucking|transport`,
  ],
  [
    'NMDPRA licenses lubricant sellers, and SON gives the marks for the product',
    'route/lubricants-distribution/storage-and-sales-licence route/lubricants-distribution/product-marks',
    'lubricant*, engine|lube|motor oil',
    'sell',
  ],
  [
    'NMDPRA licenses the import, storage, transport and sale of petroleum products',
    licensed,
    `petroleum product*, ${fuel}`,
    'import importation importer supply sale storage',
  ],
  [
    'NUPRC regulates exploration and production',
    'pia-commission/0',
    'exploration and? production?, crude? oil|gas production|producer*|well*|field*, crude oil?, drilling',
  ],
  [
    'NUPRC issues drilling and seismic permits',
    'pia-commission/1',
    'drilling|seismic permit*|survey*|permission|approval|licence, drill a|an? oil|gas? well*',
  ],
  [
    'NUPRC runs the bid rounds for oil blocks',
    'pia-commission/1',
    'marginal|oil? field|block? licensing|bid|bidding round*',
    running,
  ],
  [
    'The Minister of Petroleum grants prospecting licences and mining leases, on the recommendation of NUPRC',
    'pia-minister/1',
    'oil block*, mining|prospecting lease*|licence*, ppl*, pml*',
  ],
  [
    'NMDPRA licenses crude oil export terminals, and NUPRC regulates how they operate',
    'term/export-terminal pia-commission/2',
    'crude? oil? export|loading|oil terminal*',
  ],
  [
    'NUPRC enforces the rules on gas flaring in upstream operations',
    'pia-gas-flaring/0',
    'gas? flaring|flare|flares',
  ],
  [
    'NOSDRA monitors and responds to oil spills',
    'term/nosdra term/oil-spill',
    'oil|fuel? spill*|spillage*',
    'incident',
  ],
  [
    'The company whose facility is affected cleans up an oil spill',
    'term/oil-spill',
    'oil? spill*|spillage clean|cleaning|cleanup up?, clean*|cleaning up? an|the? oil? spill*|spillage',
    'clean cleanup',
  ],
  [
    'The Nigeria Revenue Service (NRS) collects petroleum royalties and federal taxes',
    'term/nigeria-revenue-service pia-taxes-and-royalties/5',
    'royalty|royalties|tax|taxes',
    'collect administer pay paid federal',
  ],
  [
    'NCDMB puts the Nigerian content law into effect',
    'pia-nigerian-content/0',
    'local|nigerian content law|act|rules?',
  ],
  [
    'NCDMB issues equipment certificates (NCEC) and runs the NOGIC JQS register',
    `term/ncdmb +${service}/nogic-jqs`,
    'ncec, nigerian? content? equipment certificate*, nogic? jqs, nogicjqs, joint qualification system',
    running,
  ],
  [
    'NEITI audits the oil and gas industry',
    'term/neiti sources/neiti',
    'audit*|auditor*',
    'audit carry out year cover',
  ],
  [
    'NUPRC issues service permits for upstream work, and NMDPRA for midstream and downstream work',
    `term/service-permit +${service}/upstream-service-permit +${service}/downstream-service-permit`,
    'service permit*, ogisp, mdogisp',
    'both oilfield contractor',
  ],
  [
    'NMDPRA checks the accuracy of fuel pumps and the quality of petroleum products',
    'pia-authority/1 route/filling-station/pump-accuracy',
    `${fuel}? pump* accuracy?, ${fuel}? quality, quality of the? ${fuel}, quality of petroleum products`,
  ],
  [
    'The market sets the price of petrol and diesel, not a regulator',
    'pia-fuel-and-gas-prices/0',
    'petrol|fuel|diesel pump? price*, pump? price* of petrol|fuel|diesel, pump price*',
    pricing,
  ],
  [
    'NUPRC handles host community trusts for upstream companies, and NMDPRA for midstream ones',
    'pia-host-community-trusts/2',
    'host community|communities development? trust*|fund*?, hcdt*',
  ],
  [
    'The Federal Ministry of Petroleum Resources makes petroleum policy',
    'term/mpr pia-minister/0',
    'petroleum|oil|gas policy|policies',
    `${pricing} make`,
  ],
  [
    'The Corporate Affairs Commission (CAC) registers companies',
    'term/cac +route/filling-station/company-registration',
    'company|business registration, register|registers|registering|registration of? a|my|our|your? new? company|companies|business|businesses',
    'register registration',
  ],
  [
    'The Nigeria Data Protection Commission (NDPC) handles data protection',
    'route/gas-logistics-software/data-protection',
    'personal? data protection|privacy law*|act|rules?',
  ],
  [
    'NUPRC regulates upstream work (exploration, development and production)',
    'term/upstream',
    'upstream',
  ],
  [
    'NMDPRA regulates midstream work (processing, transport and storage)',
    'term/midstream',
    'midstream',
  ],
  [
    'NMDPRA regulates downstream work (distribution and retail sale)',
    'term/downstream',
    'downstream',
  ],
];

/** For "who regulates oil and gas" and "who issues licences", which name no activity. */
export const general: Duty = {
  title:
    'Two regulators share the industry: NUPRC for upstream, NMDPRA for midstream and downstream',
  from: 'pia-overview/2',
};
export const licences: Duty = {
  title:
    'NUPRC and NMDPRA issue licences, and the Minister of Petroleum grants the main upstream ones',
  from: 'pia-minister/1 pia-licence-applications/0',
};

/** The activities, as phrases of a question. */
export const activities = phraseList<Duty>(
  allDuties.flatMap(([title, from, says, knows]) => {
    const duty = { title, from, knows };
    return says
      .replace(/(\w+)\*/g, '$1|$1s')
      .split(', ')
      .map((phrase) => [phrase, duty] as const);
  }),
);
