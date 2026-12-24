import assert from 'node:assert/strict';
import test from 'node:test';
import {
  general,
  licences,
  allDuties,
  type Duty,
} from '../../../../src/assistant/intents/regulators/duties.ts';
import regulators from '../../../../src/assistant/intents/regulators/index.ts';
import {
  bodiesIn,
  roles,
  sentenceAbout,
  shortName,
} from '../../../../src/assistant/intents/regulators/roles.ts';
import { statements } from '../../../../src/assistant/intents/regulators/statements.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { quote, quotes } from '../../../../src/assistant/respond/quote.ts';
import { realContext } from '../../../fixtures/assistant.ts';

/** Asks this intent alone. */
const ask = (question: string) =>
  trace(question, realContext, { intents: { regulators } }).response;

/** One answer, worked out by hand from data/, and the questions that lead to it. */
interface Expected {
  /** The bodies that the reply is about, by id. */
  about: string;
  /** What the first line says. */
  first: RegExp;
  /** What the rest of the reply has to say as well. */
  says?: RegExp;
  /** A source, and a part of the place in it. */
  cites: readonly [source: string, place?: string];
  asked: readonly string[];
}

function check(name: string, answers: readonly Expected[]) {
  for (const { about, first, says, cites, asked } of answers)
    for (const question of asked)
      test(`${name}: ${question}`, () => {
        const { kind, title, query, blocks, citations, links } = ask(question);
        assert.equal(kind, 'answer');
        assert.match(query.intent, /^(regulator|content|glossary)$/);
        assert.match(title, first);
        if (says) assert.match(JSON.stringify(blocks), says);
        const bodies = query.entities.filter((id) => id.startsWith('body/'));
        assert.deepEqual(
          bodies.map((id) => id.slice(5)).sort(),
          about.split(' ').filter(Boolean).sort(),
        );
        const cited = citations.find(({ id }) => id === cites[0]);
        assert.ok(cited, `cites ${citations.map(({ id }) => id).join()}`);
        if (cites[1]) assert.ok(cited.locators?.join().includes(cites[1]), String(cited.locators));
        assert.ok(links.length);
      });
}

check('who is responsible for an activity', [
  {
    about: 'nmdpra',
    first: /^NMDPRA licenses and regulates fuel depots$/,
    says: /bulk storage and sale.*depots/,
    cites: ['pia-2021', 'Section 174(1)'],
    asked: [
      'who do I go to for a depot licence',
      'Which office gives approval for a petrol depot?',
      'fuel depots are regulated by who?',
      'We want to open a tank farm in Warri. Who do we apply to?',
    ],
  },
  {
    about: 'nmdpra',
    first: /^NMDPRA licenses and regulates filling stations$/,
    says: /retail licence/,
    cites: ['pia-2021', 'Section 203'],
    asked: [
      'who dey control filling station for Naija',
      'Which government agency is responsible for petrol stations?',
      'filling station licence, na who dey give am',
      'who can approve my fuel station in Kano',
      'who regulate feeling station',
    ],
  },
  {
    about: 'nmdpra',
    first: /^NMDPRA licenses cooking gas \(LPG\) sellers$/,
    says: /Category D/,
    cites: ['lpg-category-d'],
    asked: [
      'Who licenses cooking gas shops?',
      'which body handles gas cylinder shop',
      'where do I go for LPG retail licence',
      'Who is in charge of LPG distribution?',
    ],
  },
  {
    about: 'nmdpra',
    first: /^NMDPRA licenses LPG refilling plants$/,
    cites: ['lpg-plant'],
    asked: ['Who approves an LPG refilling plant?', 'cooking gas plant licence na which agency'],
  },
  {
    about: 'nmdpra mpr',
    first:
      /^NMDPRA regulates refineries, and the Minister of Petroleum issues the licence to establish one$/,
    cites: ['pia-2021', 'Section 111(1)'],
    asked: [
      'who regulates refineries',
      'Who gives the licence for a modular refinery?',
      'Which authority oversees petroleum refining?',
    ],
  },
  {
    about: 'nmdpra',
    first: /^NMDPRA regulates main pipelines/,
    says: /midstream/i,
    cites: ['pia-2021', '318'],
    asked: ['Who oversees gas pipelines?', 'which body is in charge of oil pipelines in Nigeria'],
  },
  {
    about: 'nmdpra',
    first:
      /^NMDPRA licenses gas processing, transport and distribution, and LNG and fertiliser plants$/,
    cites: ['pia-2021', 'Section 125'],
    asked: ['Who regulates LNG plants?', 'who licenses a gas processing plant'],
  },
  {
    about: 'naddc nmdpra',
    first: /^NADDC accredits CNG conversion workshops/,
    says: /NMDPRA/,
    cites: ['naddc-cng-ev-portal'],
    asked: [
      'who approves CNG conversion workshops',
      'Which agency accredits a CNG conversion centre?',
    ],
  },
  {
    about: 'frsc nmdpra',
    first: /^NMDPRA approves petrol tankers, and FRSC certifies the safety of fleets$/,
    cites: ['nmdpra-operations-regulations-2025', '9(1)(g)'],
    asked: ['Who regulates petrol tankers?', 'which body handles fuel haulage'],
  },
  {
    about: 'nmdpra son',
    first: /^NMDPRA licenses lubricant sellers, and SON gives the marks for the product$/,
    cites: ['son-product-authentication-faq'],
    asked: ['who regulates engine oil sellers', 'Who is responsible for lubricants?'],
  },
  {
    about: 'nuprc',
    first: /^NUPRC regulates exploration and production$/,
    says: /upstream/,
    cites: ['pia-2021', 'Sections 4(3) and 5'],
    asked: [
      'Who controls oil exploration in Nigeria?',
      'which regulator covers crude oil production',
      'who dey in charge of oil wells',
    ],
  },
  {
    about: 'nuprc',
    first: /^NUPRC issues drilling and seismic permits$/,
    cites: ['pia-2021', 'Section 7'],
    asked: ['Who issues drilling permits?', 'who gives permission to drill a well'],
  },
  {
    about: 'nuprc',
    first: /^NUPRC runs the bid rounds for oil blocks$/,
    cites: ['pia-2021', 'Section 7'],
    asked: ['Which agency runs the licensing round?', 'who organises the bid round'],
  },
  {
    about: 'mpr nuprc',
    first:
      /^The Minister of Petroleum grants prospecting licences and mining leases, on the recommendation of NUPRC$/,
    cites: ['pia-2021', 'Section 3(1)(g)'],
    asked: [
      'who grants a petroleum prospecting licence',
      'Who gives out oil blocks?',
      'who awards petroleum mining leases',
      'who issues PPL',
    ],
  },
  {
    about: 'nmdpra nuprc',
    first: /^NMDPRA licenses crude oil export terminals, and NUPRC regulates how they operate$/,
    cites: ['pia-2021', '7(ee)'],
    asked: [
      'Who regulates crude oil export terminals?',
      'which body is responsible for export terminals',
    ],
  },
  {
    about: 'nosdra',
    first: /^NOSDRA monitors and responds to oil spills$/,
    says: /responsible for the clean-up/,
    cites: ['nosdra-about-oil-spills'],
    asked: [
      'Which agency deals with oil spills?',
      'who dey handle oil spill matter',
      'who monitors oil spillage',
    ],
  },
  {
    about: 'nrs',
    first: /^The Nigeria Revenue Service \(NRS\) collects petroleum royalties and federal taxes$/,
    cites: ['nigeria-tax-act-2025', 'Seventh Schedule'],
    asked: ['Who collects oil royalties?', 'who do oil companies pay royalty to'],
  },
  {
    about: 'nrs',
    first: /^The Nigeria Revenue Service \(NRS\) collects petroleum royalties and federal taxes$/,
    cites: ['nigeria-tax-administration-act-2025', 'Section 3(1)'],
    asked: ['which body collects petroleum taxes', 'who collects tax from oil companies'],
  },
  {
    about: 'ncdmb',
    first: /^NCDMB puts the Nigerian content law into effect$/,
    cites: ['nigerian-content-act-2010', 'Sections 4 and 5'],
    asked: ['Who enforces local content?', 'which board handles Nigerian content'],
  },
  {
    about: 'ncdmb',
    first: /^NCDMB issues equipment certificates \(NCEC\) and runs the NOGIC JQS register$/,
    cites: ['ncdmb-equipment-certificate'],
    asked: ['who issues NCEC', 'Which agency gives the equipment certificate?'],
  },
  {
    about: 'ncdmb',
    first: /^NCDMB issues equipment certificates \(NCEC\) and runs the NOGIC JQS register$/,
    cites: ['nogic-jqs'],
    asked: ['who runs NOGIC JQS', 'Who manages the joint qualification system?'],
  },
  {
    about: 'nmdpra nuprc',
    first:
      /^NUPRC issues service permits for upstream work, and NMDPRA for midstream and downstream work$/,
    says: /Oil and Gas Industry Service Permit \(OGISP\)/,
    cites: ['nuprc-service'],
    asked: ['Who gives oil and gas service permits?', 'who issues OGISP and MDOGISP'],
  },
  {
    about: 'nmdpra',
    first: /^NMDPRA receives and investigates complaints from fuel and gas customers$/,
    says: /customer service desk/,
    cites: ['nmdpra-operations-regulations-2025', 'Regulation 130'],
    asked: [
      'Who do I complain to about bad fuel?',
      'where can I report a filling station',
      'who should I report a petrol station to',
      'My cooking gas was short. Where do I complain?',
    ],
  },
  {
    about: 'nmdpra',
    first: /^NMDPRA checks the accuracy of fuel pumps and the quality of petroleum products$/,
    cites: ['fmino-weights-measures'],
    asked: ['Who checks fuel pumps?', 'which agency tests pump accuracy'],
  },
  {
    about: '',
    first: /^The market sets the price of petrol and diesel, not a regulator$/,
    says: /free market pricing/,
    cites: ['pia-2021', 'Section 205'],
    asked: ['who sets petrol price', 'Who controls the price of fuel?', 'who dey fix fuel price'],
  },
  {
    about: 'nmdpra nuprc',
    first:
      /^NUPRC handles host community trusts for upstream companies, and NMDPRA for midstream ones$/,
    cites: ['pia-2021', 'Section 238'],
    asked: [
      'Who regulates host community trusts?',
      'which body approves the host community development trust',
    ],
  },
  {
    about: 'cac',
    first: /^The Corporate Affairs Commission \(CAC\) registers companies$/,
    cites: ['cac'],
    asked: ['Which body registers companies?', 'who handles company registration'],
  },
  {
    about: 'ndpc',
    first: /^The Nigeria Data Protection Commission \(NDPC\) handles data protection$/,
    cites: ['ndpc', 'Section'],
    asked: [
      'who is in charge of data protection',
      'Which agency enforces the data protection law?',
    ],
  },
  {
    about: 'nmdpra nuprc',
    first:
      /^Two regulators share the industry: NUPRC for upstream, NMDPRA for midstream and downstream$/,
    cites: ['pia-2021', 'Section 4(1) and (3)'],
    asked: [
      'Who regulates oil and gas in Nigeria?',
      'Who are the regulators?',
      'which agencies regulate the petroleum industry',
      'How many regulators does the oil sector have?',
      'list the petroleum regulators',
    ],
  },
  {
    about: 'mpr nmdpra nuprc',
    first:
      /^NUPRC and NMDPRA issue licences, and the Minister of Petroleum grants the main upstream ones$/,
    cites: ['pia-2021', 'Section 111(1)'],
    asked: ['who gives out oil and gas licences', 'Which body issues petroleum licences?'],
  },
]);

check('what a body does', [
  {
    about: 'nuprc',
    first: /^NUPRC is the regulator of upstream petroleum operations/,
    says: /drilling and seismic permits/,
    cites: ['pia-2021', 'Section 7'],
    asked: [
      'What are the functions of NUPRC?',
      'wetin be the work of NUPRC',
      'NUPRC duties',
      'what is NUPRC responsible for',
      'Tell me about NUPRC',
      'What does the Nigerian Upstream Petroleum Regulatory Commission do?',
    ],
  },
  {
    about: 'nmdpra',
    first: /^NMDPRA is the regulator of midstream and downstream petroleum operations/,
    says: /quality of petroleum products/,
    cites: ['pia-2021', 'Section 32'],
    asked: [
      'What does NMDPRA do?',
      'NMDPRA role',
      'wetin NMDPRA dey do',
      'What is NMDPRA in charge of?',
      'explain the mandate of the NMDPRA',
    ],
  },
  {
    about: 'ncdmb',
    first: /^NCDMB is the federal board that puts/,
    cites: ['nogic-jqs'],
    asked: ['What is the job of NCDMB?', 'what does the content board do', 'function of NCDMB'],
  },
  {
    about: 'nnpc',
    first: /^NNPC Limited is the national petroleum company/,
    says: /not a regulator/,
    cites: ['pia-2021', 'Sections 53, 54 and 64'],
    asked: ['What does NNPC do?', 'what is the role of NNPCL', 'NNPC functions'],
  },
  {
    about: 'mpr',
    first: /^The Federal Ministry of Petroleum Resources forms and carries out policy/,
    says: /policy directions to both regulators/,
    cites: ['pia-2021', 'Section 3'],
    asked: [
      'What does the petroleum ministry do?',
      'what are the powers of the Minister of Petroleum',
    ],
  },
  {
    about: 'nosdra',
    first: /^NOSDRA is the federal agency responsible for monitoring and responding to oil spills/,
    cites: ['nosdra-about-oil-spills'],
    asked: ['What does NOSDRA do?', 'role of NOSDRA'],
  },
  {
    about: 'nbs',
    first: /^NBS is the national agency responsible for official statistics/,
    cites: ['nbs-about'],
    asked: ['what does NBS do', 'What is the work of the National Bureau of Statistics?'],
  },
  {
    about: 'cbn',
    first: /^The Central Bank of Nigeria issues the naira/,
    says: /crude oil prices/,
    cites: ['cbn-about', 'Mandate'],
    asked: ['What does the CBN do?'],
  },
  {
    about: 'nrs',
    first: /^The Nigeria Revenue Service collects federal taxes/,
    says: /royalties/,
    cites: ['nrs-overview'],
    asked: ['What does the Nigeria Revenue Service do?', 'what is the function of NRS'],
  },
  {
    about: 'cac',
    first: /^The Corporate Affairs Commission \(CAC\) registers companies/,
    cites: ['cac'],
    asked: ['What does CAC do?', 'functions of the Corporate Affairs Commission'],
  },
  {
    about: 'ndpc',
    first: /^The Nigeria Data Protection Commission \(NDPC\)/,
    cites: ['ndpc'],
    asked: ['what does NDPC do'],
  },
  {
    about: 'son',
    first: /^SON develops standards for products in Nigeria/,
    says: /lubricants/,
    cites: ['son-product-authentication-faq'],
    asked: ['What does SON do?', 'what is the role of the Standards Organisation of Nigeria'],
  },
  {
    about: 'frsc',
    first: /^FRSC is the federal corps for safety on the roads$/,
    says: /fleets/,
    cites: ['frsc-rtsss'],
    asked: ['role of FRSC', 'what is the job of FRSC'],
  },
  {
    about: 'frsc',
    first: /^FRSC is the federal corps .*checks tankers at depots before they load$/,
    cites: ['frsc-rtsss'],
    asked: ['what does FRSC do for petrol tankers', 'what does FRSC do for tankers'],
  },
  {
    about: 'nuprc',
    first: /^NUPRC stands for Nigerian Upstream Petroleum Regulatory Commission$/,
    cites: ['nuprc'],
    asked: ['What is the full meaning of NUPRC?', 'full name of NUPRC', 'NUPRC full meaning'],
  },
  {
    about: 'neiti',
    first: /^NEITI stands for Nigeria Extractive Industries Transparency Initiative$/,
    cites: ['eiti-nigeria'],
    asked: ['what does NEITI stand for'],
  },
  {
    about: 'dpr',
    first: /^DPR stands for Department of Petroleum Resources$/,
    says: /NUPRC and NMDPRA/,
    cites: ['pia-2021', '313'],
    asked: ['DPR stands for what'],
  },
]);

check('yes, no, and what a body does not do', [
  {
    about: 'nmdpra nuprc',
    first: /^No\. NMDPRA licenses and regulates filling stations$/,
    cites: ['pia-2021', 'Section 203'],
    asked: [
      'Does NUPRC regulate filling stations?',
      'Is NUPRC in charge of petrol stations?',
      'na NUPRC dey control filling station?',
    ],
  },
  {
    about: 'nmdpra',
    first: /^Yes\. NMDPRA licenses and regulates fuel depots$/,
    cites: ['pia-2021', 'Section 174(1)'],
    asked: [
      'Is NMDPRA responsible for depots?',
      'Does the NMDPRA regulate tank farms?',
      'Are depots regulated by NMDPRA?',
    ],
  },
  {
    about: 'mpr nmdpra nuprc',
    first:
      /^No\. The Minister of Petroleum grants prospecting licences and mining leases, on the recommendation of NUPRC$/,
    cites: ['pia-2021', 'Section 3(1)(g)'],
    asked: ['Can NMDPRA give me an oil block?', 'does NMDPRA issue mining leases'],
  },
  {
    about: 'mpr nuprc',
    first: /^In part\. The Minister of Petroleum grants prospecting licences/,
    cites: ['pia-2021', 'Section 3(1)(g)'],
    asked: ['Does NUPRC grant petroleum prospecting licences?', 'can NUPRC award oil blocks'],
  },
  {
    about: 'nmdpra nuprc',
    first:
      /^In part\. NMDPRA licenses crude oil export terminals, and NUPRC regulates how they operate$/,
    cites: ['pia-2021', '7(ee)'],
    asked: ['Does NUPRC regulate export terminals?'],
  },
  {
    about: 'nmdpra nnpc nuprc',
    first: /^No\. Two regulators share the industry/,
    says: /not a regulator/,
    cites: ['pia-2021', 'Sections 53, 54 and 64'],
    asked: ['Does NNPC regulate oil and gas?', 'is NNPC in charge of regulating the oil industry'],
  },
  {
    about: 'nnpc',
    first: /^No\. NNPC Limited is the national petroleum company/,
    says: /NUPRC.*NMDPRA/,
    cites: ['pia-2021', 'Section 4(1) and (3)'],
    asked: ['is nnpc limited a regulator?', 'NNPC na regulator?', 'Is NNPCL still a regulator'],
  },
  {
    about: 'nuprc',
    first: /^Yes\. NUPRC is the regulator of upstream petroleum operations/,
    cites: ['pia-2021', 'Section 4(1) and (3)'],
    asked: ['Is NUPRC a regulator?'],
  },
  {
    about: 'nmdpra',
    first: /^No\. The market sets the price of petrol and diesel, not a regulator$/,
    cites: ['pia-2021', 'Section 205'],
    asked: ['Does NMDPRA set the petrol price?', 'Is it NMDPRA that fixes fuel prices?'],
  },
  {
    about: 'nnpc',
    first: /^No\. The market sets the price of petrol and diesel, not a regulator$/,
    cites: ['pia-2021', 'Section 205'],
    asked: ['does NNPC control the price of petrol'],
  },
  {
    about: 'nrs',
    first:
      /^Yes\. The Nigeria Revenue Service \(NRS\) collects petroleum royalties and federal taxes$/,
    cites: ['nigeria-tax-act-2025'],
    asked: ['Does FIRS collect oil royalty?'],
  },
  {
    about: 'nrs nuprc',
    first:
      /^No\. The Nigeria Revenue Service \(NRS\) collects petroleum royalties and federal taxes$/,
    cites: ['nigeria-tax-act-2025'],
    asked: ['Does NUPRC collect royalties?', 'Do oil companies pay royalty to NUPRC?'],
  },
  {
    about: 'nuprc',
    first: /^NUPRC does not regulate midstream and downstream operations$/,
    says: /responsible for upstream petroleum operations only/,
    cites: ['pia-2021', 'Sections 4(3) and 5'],
    asked: [
      'What does NUPRC not do?',
      'what is NUPRC not responsible for',
      'wetin NUPRC no dey do',
    ],
  },
  {
    about: 'nmdpra',
    first: /^NMDPRA does not regulate exploration and production$/,
    cites: ['pia-2021', 'Section 29(1) and (3)'],
    asked: ['What does NMDPRA not regulate?', "what doesn't NMDPRA do"],
  },
  {
    about: 'nnpc',
    first: /^NNPC does not regulate the industry$/,
    cites: ['pia-2021', 'Sections 53, 54 and 64'],
    asked: ['what does NNPC not do'],
  },
]);

check('two bodies, and the ones that are gone', [
  {
    about: 'nmdpra nuprc',
    first:
      /^(NUPRC is the regulator of upstream .*\. )?NMDPRA is the regulator of midstream and downstream petroleum operations(\. NUPRC is the regulator of upstream .*)?$/,
    says: /exploration.*technical and commercial/,
    cites: ['nmdpra'],
    asked: [
      'NUPRC vs NMDPRA',
      'compare NUPRC and NMDPRA',
      'how is NMDPRA different from NUPRC',
      'what differentiates NMDPRA from NUPRC',
      'wetin be the difference between NMDPRA and NUPRC',
    ],
  },
  {
    about: 'nmdpra nuprc',
    first:
      /^No\. (?=.*NUPRC is the regulator of upstream).*NMDPRA is the regulator of midstream and downstream/,
    cites: ['nmdpra'],
    asked: ['Are NUPRC and NMDPRA the same?', 'Is NMDPRA the same as NUPRC?'],
  },
  {
    about: 'nnpc nuprc',
    first: /^NNPC Limited is the national petroleum company.*\. NUPRC is the regulator of upstream/,
    cites: ['pia-2021', 'Sections 53, 54 and 64'],
    asked: ['difference between NNPC and NUPRC', 'NNPC and NUPRC, what is the difference?'],
  },
  {
    about: 'mpr nnpc',
    first:
      /^NNPC Limited is the national petroleum company.*\. The Federal Ministry of Petroleum Resources forms and carries out policy/,
    cites: ['mpr'],
    asked: ['What is the difference between NNPC and the Ministry of Petroleum?'],
  },
  {
    about: 'ncdmb nuprc',
    first: /^NCDMB is the federal board .*\. NUPRC is the regulator of upstream/,
    cites: ['nogic-jqs'],
    asked: ['NCDMB versus NUPRC'],
  },
  {
    about: 'dpr nmdpra nuprc',
    first: /^NUPRC and NMDPRA took over from DPR$/,
    says: /stayed valid/,
    cites: ['pia-2021', '313'],
    asked: [
      'Who took over from DPR?',
      'does DPR still exist',
      'DPR still dey?',
      'what happened to the Department of Petroleum Resources',
      'what is the new name of DPR',
      'Is DPR now NUPRC?',
      'which body replaced DPR',
      'what was NUPRC called before',
    ],
  },
  {
    about: 'nmdpra pppra',
    first: /^NMDPRA took over from PPPRA and the Petroleum Equalisation Fund$/,
    cites: ['pia-2021', '313'],
    asked: ['What replaced PPPRA?', 'who took over the work of PPPRA', 'Does PPPRA still exist?'],
  },
  {
    about: 'nrs',
    first: /^The Nigeria Revenue Service \(NRS\) replaced FIRS$/,
    cites: ['nigeria-tax-administration-act-2025', 'Section 3(1)'],
    asked: ['What replaced FIRS?', 'is FIRS still there', 'what is the new name of FIRS'],
  },
  {
    about: 'nmdpra pppra',
    first: /^NMDPRA took over from PPPRA and the Petroleum Equalisation Fund$/,
    cites: ['pia-2021', '313'],
    asked: ['who took over from the Petroleum Equalisation Fund'],
  },
  {
    about: 'dpr nmdpra nuprc',
    first: /^NUPRC and NMDPRA took over from DPR, so renew with the one for your work$/,
    says: /service permit/i,
    cites: ['nuprc-service'],
    asked: ['Where do I renew my DPR licence?', 'who go renew my DPR permit'],
  },
  {
    about: 'nmdpra nuprc',
    first: /^The Petroleum Industry Act set up NUPRC and NMDPRA, and began on 16 August 2021$/,
    cites: ['pia-2021', 'Commencement note'],
    asked: ['When was NUPRC created?', 'which law set up NUPRC', 'what year was NUPRC established'],
  },
  {
    about: 'nmdpra nuprc',
    first: /^The Petroleum Industry Act set up NUPRC and NMDPRA, and began on 16 August 2021$/,
    cites: ['pia-2021', 'Commencement note'],
    asked: ['when did NMDPRA start', 'What Act established NMDPRA?'],
  },
]);

check('registering with a body and getting its licence', [
  {
    about: 'ncdmb',
    first: /^Register with NCDMB through NOGIC JQS$/,
    says: /letter of intent/,
    cites: ['nogic-jqs-service-companies', 'Steps 1 and 2'],
    asked: [
      'how to register with NCDMB',
      'I want to register my company with NCDMB',
      'NCDMB registration',
      'where can I register with NCDMB',
      'how I go take register for NCDMB',
      'steps to register on NOGIC JQS',
    ],
  },
  {
    about: 'cac',
    first: /^Register a company with the Corporate Affairs Commission \(CAC\)$/,
    says: /Reserve a name/,
    cites: ['cac'],
    asked: [
      'how do I register with CAC',
      'CAC registration',
      'how to register a company',
      'where I go fit register company',
      'where do I go to register my company',
      'How can I register my business with the Corporate Affairs Commission?',
    ],
  },
  {
    about: 'ndpc',
    first: /^Register with the Data Protection Commission \(NDPC\) at one of three levels$/,
    says: /Ultra-High Level.*₦250,000.*Extra-High Level.*₦100,000.*Ordinary High Level.*₦10,000/,
    cites: ['ndpc-registration-notice-2024', 'Paragraph'],
    asked: [
      'how do I register with NDPC',
      'NDPC registration',
      'What are the NDPC registration levels?',
      'who must register with NDPC',
    ],
  },
  {
    about: 'mpr nuprc',
    first:
      /^NUPRC issues service permits \(OGISP\), and the Minister of Petroleum grants the main upstream licences$/,
    cites: ['nuprc-service'],
    asked: ['how do I register with NUPRC', 'how to get NUPRC permit', 'how do I apply to NUPRC'],
  },
  {
    about: 'mpr nuprc',
    first:
      /^NUPRC issues service permits \(OGISP\), and the Minister of Petroleum grants the main upstream licences$/,
    cites: ['pia-2021', 'Section'],
    asked: ['how can my company get a NUPRC licence', 'where do I apply for NUPRC licence'],
  },
  {
    about: 'nmdpra',
    first: /^Which NMDPRA licence you need depends on what you do$/,
    says: /LPG and CNG retailing.*retail sites/,
    cites: ['nmdpra-operations-regulations-2025'],
    asked: [
      'how to register with NMDPRA',
      'I need NMDPRA licence',
      'what are the NMDPRA licences',
      'where do I apply for an NMDPRA permit',
      'which licences does NMDPRA issue',
    ],
  },
]);

check('who publishes a figure, and who audits', [
  {
    about: 'nbs',
    first: /^NBS publishes monthly surveys of fuel and cooking gas prices$/,
    says: /shows no figures/,
    cites: ['nbs-petrol-price-watch'],
    asked: ['Who publishes petrol prices?', 'which body releases the pump price of petrol'],
  },
  {
    about: 'nbs',
    first: /^NBS publishes monthly surveys of fuel and cooking gas prices$/,
    cites: ['nbs-diesel-price-watch'],
    asked: ['which agency publishes the price of diesel'],
  },
  {
    about: 'nbs',
    first: /^NBS publishes monthly surveys of fuel and cooking gas prices$/,
    cites: ['nbs-kerosene-price-watch'],
    asked: ['who releases kerosene prices'],
  },
  {
    about: 'neiti',
    first: /^NEITI audits the oil and gas industry$/,
    says: /2024/,
    cites: ['neiti'],
    asked: ['Who audits the oil industry?', 'which body does the oil and gas audit'],
  },
  {
    about: 'nnpc',
    first: /^The Government owns all shares of NNPC Limited$/,
    says: /Ministry of Finance Incorporated/,
    cites: ['pia-2021', 'Section 53(1) and (3)'],
    asked: [
      'Who owns NNPC?',
      'is NNPC a private company',
      'is NNPC a government company',
      'who are the shareholders of NNPC Limited',
    ],
  },
]);

test('the notice has three levels, and the reader sees what each one asks for', () => {
  for (const question of [
    'My gas shop has 300 customers. Which NDPC level is that?',
    'which NDPC level for 2,000 customers',
  ]) {
    const { kind, blocks } = ask(question);
    assert.equal(kind, 'answer', question);
    assert.match(JSON.stringify(blocks), /more than 5,000 people.*more than 1,000.*more than 200/s);
    assert.match(JSON.stringify(blocks), /Ask the Commission whether you have to register/);
  }
});

test('a question that this intent does not fully understand gets no answer from it', () => {
  for (const question of [
    // Another subject, another country, another kind of question.
    'who regulates electricity',
    'who regulates solid minerals in Nigeria',
    'Who regulates petrol stations in Ghana?',
    'who owns the filling station in Ikeja',
    'who can get a depot licence',
    'which licence do I need for a depot',
    'how much is NMDPRA licence for filling station',
    'How long does NMDPRA take to approve a depot?',
    'who is the head of NUPRC',
    'Who is the Minister of Petroleum?',
    'why was DPR scrapped',
    'does NUPRC regulate only pipelines',
    'what did NUPRC say about Bonga',
    'Who regulates NNPC?',
    'Who regulates NUPRC?',
    'who supervises NMDPRA',
    'who does NUPRC report to',
    'who are the cooking gas sellers in Lagos',
    'who are the filling stations in Ikeja',
    'who sells diesel in Kano',
    'who handles tax on petrol',
    // The duties of the regulators do not say whether another body is one of the government.
    'Is NEITI an agency?',
    'is NMDPRA a government agency',
    'who controls gas supply',
    'how many depots does NMDPRA regulate',
    'Are there jobs at NUPRC?',
    'what is the latest news about NUPRC',
    'NUPRC phone number',
    'What changed?',
    'where do u get ur oil numbers from',
    'does NMDPRA regulate Shell',
    'oil production by NNPC',
    'NUPRC fined which company',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('a place changes nothing about the regulator, and the reply says what does change', () => {
  const { interpretation, blocks } = ask('Who regulates filling stations in Lagos?');
  assert.match(interpretation, /Lagos/);
  assert.match(JSON.stringify(blocks), /same in every state/);
});

/** Every address of a list, without the "+" and the ranges that quotes() reads. */
const addressesIn = (from = ''): string[] => from.split(' ').filter(Boolean);
const duties: readonly Duty[] = [
  ...allDuties.map(([title, from]) => ({ title, from })),
  general,
  licences,
];

test('every text that an answer stands on is there', () => {
  const lists = [
    ...duties.map(({ from }) => from),
    ...statements.map(({ from }) => from),
    ...Object.values(roles).flatMap(({ from, not, register }) => [from, not?.[1], register?.[1]]),
  ];
  for (const address of lists.flatMap(addressesIn)) {
    const [, start, first, last] = /^(.*\/)(\d+)-(\d+)$/.exec(address) ?? [];
    for (const one of start ? [`${start}${first}`, `${start}${last}`] : [address])
      assert.ok(quote(one, realContext), one);
  }
});

test('the texts behind a line name every body that it calls responsible', () => {
  for (const { title, from } of duties) {
    const said = quotes(from, realContext)
      .map(({ label, text }) => `${label}. ${text}`)
      .join(' ');
    for (const id of bodiesIn(title)) {
      const { name } = realContext.lexicon.bodies.get(id) ?? { name: '' };
      const names = id === 'mpr' ? ['the Minister', name] : [id.toUpperCase(), name];
      assert.ok(
        names.some((own) => said.includes(own)),
        `${title}: ${id}`,
      );
    }
  }
});

test('every body has a name and a sentence', () => {
  for (const id of Object.keys(roles)) {
    const body = realContext.lexicon.bodies.get(id);
    assert.ok(body, id);
    assert.deepEqual(bodiesIn(shortName(body)), [id]);
    assert.doesNotMatch(sentenceAbout(body, realContext), /undefined/);
  }
});
