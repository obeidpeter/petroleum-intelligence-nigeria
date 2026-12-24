// Questions about the glossary, the guides, the calendar, the licence blocks and the tables. The
// answers were worked out by hand from data/ before the code that gives them existed.
//
// A figure that changes with the next file is read from data/ by a function, so that a new edition
// needs no change here. The words of a law or a definition are written out: when they change in
// data/, somebody has to look at the answer again.
import type { SiteData } from '../../src/shared/types.ts';

type Words = string | ((data: SiteData) => string);

export interface OwnQuestion {
  q: string;
  /** "answer" when left out. */
  kind?: 'not_covered' | 'clarify';
  /** Records that the reply is about, as "kind/id". */
  about?: readonly string[];
  /** What the visitor reads first: these words stand in the first block. */
  first?: Words | readonly Words[];
  /** Conditions and notes that may not be missing anywhere in the reply. */
  says?: readonly Words[];
  never?: readonly string[];
  /** The source, with a part of the place in it. */
  cites?: readonly [source: string, locator?: string];
  /** The day of the question. 2026-12-23 when left out. */
  on?: string;
}

/** A figure in a table of data/tables/, the way the site writes it. */
const cell =
  (table: string, row: string | number, column: string) =>
  ({ tables }: SiteData): string => {
    const { columns, rows } = tables.find(({ id }) => id === table)!;
    const found = rows.find(([name]) => name === row || String(name).includes(`(${row})`));
    const value = found?.[columns.findIndex(({ id }) => id === column)];
    if (typeof value !== 'number') throw new Error(`${table} has no figure for ${row}, ${column}`);
    return value.toLocaleString('en-NG', { maximumFractionDigits: 4 });
  };
const licences = (row: string, column = 'all') => cell('licence-counts', row, column);
const every = 'All licences and leases';

const blocksIn =
  (...terrains: string[]) =>
  ({ blocks }: SiteData): string =>
    String(blocks.filter(({ terrain }) => terrains.includes(terrain)).length);

export const glossaryQuestions: readonly OwnQuestion[] = [
  {
    q: 'What is a wildcat well?',
    about: ['term/exploration-well'],
    first: 'look for oil or gas in a separate field where none has been found',
  },
  { q: 'define shrinkage', about: ['term/shrinkage'], first: 'neither utilised nor flared' },
  { q: 'wetin be jetty', about: ['term/jetty'], first: 'ships tie up' },
  { q: 'What does DPK stand for?', about: ['term/kerosene'], first: 'dual purpose kerosene' },
  { q: 'what does FIRS stand for', first: 'Federal Inland Revenue Service' },
  {
    q: 'explain cost oil to me like a beginner',
    about: ['term/cost-oil'],
    first: 'to recover its costs',
    says: ['70%', '60%'],
  },
  {
    q: 'difference between associated and non-associated gas',
    about: ['term/associated-gas', 'term/non-associated-gas'],
    first: 'found together with crude oil',
    says: ['no significant quantity of crude oil'],
  },
  {
    q: 'proven vs probable reserves',
    about: ['term/proven-reserves', 'term/probable-reserves'],
    first: 'at least 90%',
    says: ['about a 50% chance'],
  },
  {
    q: 'Is aviation fuel the same as kerosene?',
    about: ['term/aviation-fuel', 'term/kerosene'],
    first: 'kerosene made to tighter rules',
  },
  { q: 'how many litres are in a barrel of oil', first: '159 litres' },
  { q: 'How many cubic feet are in one barrel of oil equivalent?', first: '6,000 cubic feet' },
  { q: 'how many gallons make a barrel', first: '42' },
  { q: 'What is 2P?', about: ['term/probable-reserves'], first: 'together are called 2P' },
  { q: 'is CNG a liquid?', about: ['term/cng'], first: 'It stays a gas' },
  {
    q: 'CNG and LNG, what is the difference?',
    about: ['term/cng', 'term/lpg-lng'],
    first: 'squeezed into strong cylinders',
    says: ['minus 162 degrees'],
  },
  { q: 'What is a farm-out agreement?', about: ['term/farm-in'], first: 'lets another company' },
  { q: 'meaning of JV for oil company', about: ['term/joint-venture'], first: 'share a petroleum' },
  { q: 'what does E10 mean', about: ['term/blending'], first: '10% fuel-grade ethanol' },
  { q: 'what is naphta', about: ['term/naphtha'], first: 'light oil from refining' },
  {
    q: 'Is bitumen petroleum?',
    about: ['term/bitumen'],
    first: 'leaves natural bitumen out of its meaning of petroleum',
  },
  { q: "what's sour crude", about: ['term/sweet-crude'], first: 'a lot of sulphur is called sour' },
  { q: 'what is an FSO', about: ['term/fpso'], first: 'without the production part' },
  { q: 'what is a daughter station', about: ['term/mother-station'], first: 'refuel vehicles' },
  {
    q: 'What is routine flaring?',
    about: ['term/gas-flaring'],
    first: 'no way to use, reinject or sell the gas',
  },
  { q: 'What is an MDOGISP?', first: 'NMDPRA’s permit for companies that provide services' },
  {
    q: 'What does "not yet published" mean on this site?',
    about: ['term/not-yet-published'],
    first: 'has not released a figure',
    says: ['does not mean zero'],
  },
  { q: 'what is mmbtu', first: 'one million of these units' },
  { q: 'What is the work of a flow station?', first: 'separates the oil, gas and water' },
  {
    q: 'is condensate the same thing as crude oil?',
    about: ['term/condensate', 'term/crude-oil'],
    first: 'separately from crude oil',
  },
  {
    q: 'explain upstream, midstream and downstream',
    about: ['term/upstream', 'term/midstream', 'term/downstream'],
    first: 'exploration',
    says: ['storage', 'retail sale'],
  },
  { q: 'What is a blowout preventer?', kind: 'not_covered' },
  { q: 'meaning of demurrage', kind: 'not_covered' },
  { q: 'what is a letter of credit', kind: 'not_covered' },
  { q: 'What is a drilling mud engineer?', kind: 'not_covered' },
  { q: 'what is the meaning of ullage', kind: 'not_covered' },
  // The name of a term is a part of a longer name that the glossary does not have.
  { q: 'What is a royalty trust?', kind: 'not_covered' },
];

export const guideQuestions: readonly OwnQuestion[] = [
  {
    q: 'Who appoints the board of NUPRC?',
    first: 'The President appoints its members and the Senate confirms them',
    cites: ['pia-2021', '11(1)'],
  },
  { q: 'How big can a prospecting licence be in deep offshore?', first: '1,000 in deep offshore' },
  {
    q: 'how soon must a discovery be reported',
    first: 'within 180 days',
    cites: ['pia-2021', '78'],
  },
  {
    q: 'how long do I have to submit a field development plan after a commercial discovery',
    first: 'two years from declaring a commercial discovery',
    cites: ['pia-2021', '79'],
  },
  { q: 'how long does an exploration licence last', first: 'three years' },
  { q: 'can a mining lease be renewed', first: 'up to 20 years', says: ['at least 12 months'] },
  {
    q: 'Can my lease be revoked if production stops?',
    first: '180 days',
    cites: ['pia-2021'],
  },
  {
    q: 'how many days notice before a licence is revoked',
    first: 'at least 60 days',
  },
  {
    q: 'Can NNPC shares be sold?',
    about: ['guide/pia-nnpc-limited'],
    first: 'cannot be sold or pledged unless the Government approves',
    cites: ['pia-2021', '53(5)'],
  },
  {
    q: 'who owns the shares of NNPC',
    first: 'belong to the Government',
    says: ['Ministry of Finance Incorporated'],
  },
  { q: 'who chairs the council of the gas infrastructure fund', first: 'The Minister chairs it' },
  { q: 'Is gas flaring an offence in Nigeria?', first: 'an offence', says: ['emergency'] },
  {
    q: 'where does the gas flaring penalty money go now',
    first: 'Federation Account',
    cites: ['eo9-2026'],
  },
  { q: 'Where must the decommissioning fund be kept?', first: 'escrow account' },
  { q: 'penalty for abandoning a well without approval', first: 'US$1,000,000' },
  {
    q: 'what percentage of host community money goes to projects',
    first: '75%',
    cites: ['pia-2021', '244'],
  },
  {
    q: 'who appoints the trustees of a host community trust',
    first: 'The company appoints the board of trustees in consultation with the communities',
  },
  { q: 'how long do host community trustees serve', first: 'four years' },
  {
    q: 'who pays when a pipeline is vandalised',
    first: 'repair',
    says: [
      'the community loses its entitlement up to the cost of the repairs',
      'does not apply when the cause is technical or natural',
    ],
  },
  {
    q: 'Does NMDPRA have to give reasons if it refuses my licence?',
    first: 'must give reasons for a refusal',
  },
  { q: 'when does an NMDPRA licence end', first: '31 December', says: ['30 days'] },
  {
    q: 'penalty for selling fuel without a licence',
    first: '₦50,000,000',
    cites: ['nmdpra-operations-regulations-2025'],
  },
  {
    q: 'can one company do upstream and downstream together',
    first: 'do not let one company do upstream, midstream and downstream work',
  },
  { q: 'Is the price of petrol controlled by government?', first: 'free market pricing' },
  { q: 'what is the royalty on gas used in Nigeria', first: '2.5%' },
  { q: 'what is the hydrocarbon tax rate', first: ['30%', '15%'] },
  {
    q: 'how much Nigerian shareholding makes a company Nigerian under the content act',
    first: '51%',
    cites: ['nigerian-content-act-2010'],
  },
  {
    q: 'what changed in the PIA in 2026',
    about: ['guide/pia-changes'],
    first: 'Nigeria Tax Act',
  },
  { q: 'how do I complain about a gas supplier', first: 'customer service desk' },
  {
    q: 'can I transfer my mining lease to another company without approval',
    first: 'without prior written consent',
    cites: ['pia-2021', '95'],
  },
  {
    q: 'does change of control count as a transfer',
    first: 'counts as a transfer',
    says: ['more than 50% of the voting power'],
  },
  { q: 'what does open access mean', first: 'treated without discrimination' },
  { q: 'how much can the levy for strategic stocks be', first: '5% of the retail price' },
  { q: 'How long does exploration data stay confidential?', first: 'five years' },
  { q: 'can an oil company work on sacred land', first: 'keep out of areas held to be sacred' },
  { q: 'can I use chemicals upstream without a permit', first: 'only with a permit' },
  { q: 'who gives out exploration licences', first: 'NUPRC grants it' },
  { q: 'What is the penalty for bribing a NUPRC officer?', kind: 'not_covered' },
  { q: 'Which section of the PIA deals with whistleblowers?', kind: 'not_covered' },
  { q: 'how do I sue NUPRC for negligence', kind: 'not_covered' },
];

export const licensingRoundQuestions: readonly OwnQuestion[] = [
  {
    q: 'what does a bid contain',
    about: ['guide/licensing-round-bids'],
    first: 'a technical bid, a commercial bid and a bid guarantee',
  },
  { q: 'how much is the bid guarantee', first: '5% of the signature bonus' },
  { q: 'how long is the bid guarantee valid', first: '180 calendar days' },
  { q: 'when will the winners of the bid round be announced', first: '7 May 2027' },
  { q: 'minimum signature bonus for the 2026 round', first: 'US$3 million' },
  { q: 'how many blocks can one company bid for', first: 'no more than two blocks' },
  {
    q: 'Can two companies bid together?',
    first: 'as a consortium',
  },
  {
    q: 'how much funding must I show for an onshore block',
    first: 'ask for more for shallow water and onshore blocks',
    says: ['US$50 million', 'US$70 million', 'ask NUPRC which amount counts'],
  },
  { q: 'are the bid round fees refundable', first: 'not refunded' },
  { q: 'how much to register for the 2026 licensing round', first: 'US$10,000' },
  {
    q: 'Can I change my bid round application after I send it?',
    first: 'do not agree on whether an application can be changed',
    says: ['before the deadline'],
  },
  { q: 'is a winning bid a licence', first: 'not yet a licence' },
  { q: 'how long does the winner have to pay the signature bonus', first: '60 days' },
  { q: 'how many companies bid in the 2025 round', first: '143 companies' },
  { q: 'how many blocks got no bid in 2025', first: ['No bids came in', '13'] },
  { q: 'who can bid in the licensing round', first: 'Nigerian and foreign companies' },
  { q: 'can NUPRC cancel the licensing round', first: 'right to cancel the round' },
  { q: 'how much to view the data of a block', first: 'US$10,000 for each session' },
  { q: "cost of the competent person's report", first: 'US$50,000' },
  {
    q: 'what type of contract do deep offshore blocks have',
    first: 'production sharing contracts',
  },
  {
    q: 'what documents do I need to register for the bid round',
    first: ['certificate of incorporation', 'tax clearance'],
  },
  { q: 'when will NUPRC publish the scoring method', first: 'after the qualification stage' },
  { q: 'how much is the rent for a block', first: 'no rent amount' },
  // Several paragraphs say that NUPRC's documents do not agree, which is about other documents.
  {
    q: 'Which documents do I need for the licensing round?',
    first: 'certificate of incorporation',
  },
  { q: 'when did registration for the 2026 round open', first: '20 November 2026' },
  { q: 'When does registration for the bid round open?', first: '20 November 2026' },
  { q: 'What time does registration close?', first: '4.30 p.m.' },
  {
    q: 'can a new company without experience bid for a block',
    first: 'management team',
    says: ['not open for category A'],
  },
  { q: 'which licence does the winner of a block get', first: 'petroleum prospecting licence' },
  { q: 'in which currency is the signature bonus paid', first: 'US dollars' },
  {
    q: 'can a foreign company win a block',
    first: 'foreign companies may apply',
    says: ['only to a company incorporated in Nigeria'],
  },
  { q: 'how many companies won blocks in the 2025 round', first: '31' },
  { q: 'does the highest signature bonus win the block', first: 'does not win a block by itself' },
  // The site does not have the names, and the reply must not sound as if it had.
  { q: 'who won PPL 2A140 in the 2026 round', kind: 'not_covered' },
];

export const calendarQuestions: readonly OwnQuestion[] = [
  { q: 'When are bids due for the 2026 licensing round?', first: '15 April 2027' },
  {
    q: 'when does registration for the bid round close',
    first: ['15 January 2027', '23 days'],
    says: ['4.30 p.m.'],
  },
  { q: 'how many days until registration closes', first: '23 days' },
  {
    q: 'Is registration for the bid round still open?',
    on: '2027-01-20',
    first: ['No. Registration closed on 15 January 2027'],
    never: ['is open', 'still open'],
  },
  {
    q: 'when is the NUPRC annual report due',
    first: '31 March 2027',
    says: ['14 November 2026'],
  },
  {
    q: 'deadline for the estimated tax return',
    first: '28 February 2027',
    says: ['starts on 1 January'],
  },
  {
    q: 'When do I renew my NMDPRA licence?',
    first: ['1 December 2026', 'passed'],
    says: ['1 December 2027', '30 days before'],
  },
  {
    q: 'What is due in January 2027?',
    first: ['14 January', '15 January', '21 January'],
    says: ['Monthly royalty return', 'registration closes'],
  },
  { q: 'which reports are due on 31 March', first: 'data protection' },
  { q: 'what deadlines are coming up', first: '30 December 2026' },
  { q: 'when must the settlor report to the regulator on the trust', first: '31 May 2027' },
  {
    q: 'annual flaring report deadline',
    about: ['event/annual-flaring-report', 'event/nmdpra-annual-flaring-report'],
    first: '31 March 2027',
    says: ['no date and no signature'],
  },
  {
    q: 'when are the flare logs due',
    about: ['event/monthly-flare-logs', 'event/nmdpra-flaring-logs'],
    first: '21 January 2027',
  },
  {
    q: 'when is the domestic gas delivery obligation allocated',
    first: ['before 1 March 2027', '28 February 2027'],
  },
  { q: 'when do the licensing round regulations lapse', first: '7 December 2027' },
  { q: 'yearly summary of payments to government, when is it due', first: '30 June 2027' },
  {
    q: 'when is the next wholesale sales report due',
    on: '2027-02-01',
    first: '28 February 2027',
  },
  { q: 'royalty estimates for five years deadline', first: '27 February 2027' },
  { q: 'when is the yearly nigerian content performance report due', first: '1 March 2027' },
  {
    q: 'decommissioning fund statement of accounts deadline',
    first: '31 March 2027',
  },
  {
    q: 'when is the 3% host community contribution due',
    first: 'no date is shown',
    never: ['days left'],
  },
  {
    q: 'when is the environmental remediation fund contribution due',
    first: ['31 March', '31 December'],
    says: ['Ask NMDPRA which date applies'],
  },
  { q: 'when do we submit the spill contingency plan', first: '31 December 2026' },
  { q: 'when will the technical bids be evaluated', first: ['16 April', '30 April 2027'] },
  { q: 'how soon after a bulk sale must I report it', first: 'Within 14 days' },
  { q: 'when are audited accounts due for upstream companies', first: '31 May 2027' },
  {
    q: 'when is the next NDPC audit return',
    on: '2027-04-02',
    first: '31 March 2028',
  },
  {
    q: 'royalty return deadline',
    about: ['event/monthly-royalty-return', 'event/annual-royalty-return'],
    first: '14 January 2027',
    says: ['31 May 2027'],
  },
  {
    q: 'who has to file the wholesale sales report',
    first: 'Wholesale suppliers of petroleum products and natural gas',
  },
  { q: 'can I pay the 0.5% levy on 22 January', first: '21 January 2027' },
  { q: 'When is the NNPC annual general meeting?', kind: 'not_covered' },
  { q: 'when is the next OPEC meeting', kind: 'not_covered' },
];

export const blockQuestions: readonly OwnQuestion[] = [
  {
    q: 'how many blocks are offshore in the 2026 round',
    first: [blocksIn('Shallow water', 'Deep offshore'), blocksIn('Shallow water')],
  },
  { q: 'how many onshore blocks are on offer', first: blocksIn('Onshore') },
  {
    q: 'how many oil blocks are in the bid round',
    first: ({ blocks }) => String(blocks.length),
  },
  {
    q: 'list the frontier blocks',
    first: blocksIn('Frontier'),
    says: ['PPL 2A151', 'PPL 2A154'],
    never: ['PPL 2A150'],
  },
  { q: 'is PPL 2A140 onshore', about: ['block/ppl-2a140'], first: 'onshore' },
  { q: 'What terrain is PPL 3019 in?', about: ['block/ppl-3019'], first: 'deep offshore' },
  { q: 'is ppl 2a155 in deep water?', about: ['block/ppl-2a155'], first: 'shallow water' },
  { q: 'how many shallow water blocks', first: blocksIn('Shallow water') },
  { q: 'how many blocks are in deep water', first: blocksIn('Deep offshore') },
  {
    q: 'which blocks are on land',
    first: blocksIn('Onshore'),
    says: ['PPL 2A127', 'frontier'],
  },
  {
    q: 'show me all the blocks in the 2026 licensing round',
    says: ['PPL 2A127', 'PPL 305-DO', 'PPL 2A151', 'PPL 2A143'],
  },
  {
    q: 'which is bigger, PPL 3012 or PPL 3018?',
    about: ['block/ppl-3012', 'block/ppl-3018'],
    first: 'no size',
  },
  { q: 'how large is PPL 2A127', about: ['block/ppl-2a127'], first: 'no size' },
  {
    q: 'are PPL 2A127 and PPL 2A137 both onshore?',
    about: ['block/ppl-2a127', 'block/ppl-2a137'],
    first: ['PPL 2A127: onshore', 'PPL 2A137: shallow water'],
  },
  {
    q: 'how many onshore and shallow water blocks are there',
    first: [blocksIn('Onshore', 'Shallow water'), blocksIn('Onshore'), blocksIn('Shallow water')],
  },
  { q: 'which terrain has the most blocks', first: ['shallow water', blocksIn('Shallow water')] },
  { q: 'tell me about block PPL 303-DO', about: ['block/ppl-303-do'], first: 'deep offshore' },
  { q: 'is block 2A128 on offer', about: ['block/ppl-2a128'], first: 'offered in the 2026 round' },
  { q: 'Is PPL 261 on offer in the 2026 round?', first: 'not among the 40 blocks' },
  {
    q: 'how many blocks were offered in the 2025 round',
    first: '50 blocks',
  },
  {
    q: 'how many of the 2025 blocks were in shallow water',
    first: '18 were in shallow water',
  },
  {
    q: 'names of the deep offshore blocks',
    says: ['PPL 3012', 'PPL 305-DO'],
    never: ['PPL 2A139'],
  },
  { q: 'any onshore blocks for the bid round?', first: blocksIn('Onshore') },
  { q: 'blocks on offer by terrain', first: ['Onshore', 'Frontier'] },
  { q: 'What is PPL 2A145?', about: ['block/ppl-2a145'], first: 'shallow water' },
  // The list has no state, no basin and no resources, so no count may be given.
  { q: 'how many blocks are on offer in Bayelsa', kind: 'not_covered' },
  { q: 'how many of the blocks have a discovery', kind: 'not_covered' },
  { q: 'how many blocks were offered in the 2020 round', kind: 'not_covered' },
  { q: 'how much oil is in PPL 3012', kind: 'not_covered' },
  { q: 'which blocks are not offshore', first: blocksIn('Onshore', 'Frontier') },
  { q: 'which blocks did Shell bid for', kind: 'not_covered' },
];

export const tableQuestions: readonly OwnQuestion[] = [
  {
    q: 'How many oil licences are there in Nigeria?',
    about: ['table/licence-counts'],
    first: licences(every),
    says: ['1 November 2026'],
    cites: ['nuprc-concession-situation-report'],
  },
  { q: 'how many OMLs does Nigeria have', first: licences('OML') },
  { q: 'how many petroleum mining leases are there', first: licences('PML') },
  { q: 'number of PPLs in Nigeria', first: licences('PPL') },
  { q: 'how many OPL remain', first: licences('OPL') },
  { q: 'how many exploration licences', first: licences('PEL') },
  { q: 'how many OML are onshore', first: licences('OML', 'onshore') },
  { q: 'how many licences are in deep offshore', first: licences(every, 'deep') },
  { q: 'how many PPL are in shallow water', first: licences('PPL', 'shelf') },
  { q: 'how many onshore licences are there', first: licences(every, 'onshore') },
  {
    q: 'how many licences are held in joint venture',
    about: ['table/licences-by-contract'],
    first: cell('licences-by-contract', every, 'joint-venture'),
  },
  {
    q: 'how many sole risk licences are there',
    first: cell('licences-by-contract', every, 'sole-risk'),
  },
  {
    q: 'how many production sharing contracts are there',
    first: cell('licences-by-contract', every, 'production-sharing'),
  },
  {
    q: 'how many licences expire in 2027',
    about: ['table/licences-by-expiry'],
    first: cell('licences-by-expiry', '2027', 'licences'),
  },
  {
    q: 'how many licences expire in 2029',
    first: cell('licences-by-expiry', '2029', 'licences'),
  },
  {
    // The register groups the years, so the count is that of the group.
    q: 'how many licences expire in 2031',
    first: [cell('licences-by-expiry', '2030 to 2034', 'licences'), '2030 to 2034'],
  },
  {
    q: 'how many oil licences have expired',
    first: cell('licences-by-expiry', 'Past the printed expiry date', 'licences'),
    says: ['does not mean expired'],
  },
  {
    q: 'how many licences have no expiry date',
    first: cell('licences-by-expiry', 'No date, conversion in progress', 'licences'),
  },
  {
    q: 'what share of crude oil comes from the five largest terminals',
    about: ['table/oil-terminal-concentration'],
    first: cell('oil-terminal-concentration', 2026, 'share'),
    says: ['January to November', 'provisional'],
  },
  {
    q: 'share of the top five terminals in 2024',
    first: cell('oil-terminal-concentration', 2024, 'share'),
  },
  {
    q: 'how much gas was flared in 2021 according to the satellite',
    about: ['table/flaring-satellite'],
    first: cell('flaring-satellite', 2021, 'total'),
    says: ['World Bank', 'estimate'],
  },
  {
    q: 'world bank gas flaring 2020',
    first: cell('flaring-satellite', 2020, 'total'),
  },
  {
    q: 'how many flares did the satellite see in 2021',
    first: cell('flaring-satellite', 2021, 'flares'),
  },
  {
    q: 'show licences by type and terrain',
    about: ['table/licence-counts'],
    says: [licences('OML'), licences('PPL', 'deep')],
  },
  {
    q: 'licences by contract type',
    about: ['table/licences-by-contract'],
    says: [cell('licences-by-contract', every, 'sole-risk')],
  },
  { q: 'how many OML are deep offshore?', first: licences('OML', 'deep') },
  // The register does not say, or the site does not have it. A count of all of them is wrong.
  { q: 'how many licences does Seplat have', kind: 'not_covered' },
  { q: 'how many oil licences are in Rivers State', kind: 'not_covered' },
  { q: 'how many licences were there in 2019', kind: 'not_covered' },
  { q: 'how many marginal field licences are there', kind: 'not_covered' },
  { q: 'how many licences were revoked', kind: 'not_covered' },
  { q: 'satellite flaring estimate for 2024', kind: 'not_covered' },
];

/**
 * Asked for the first time when the code was finished, and kept because they found faults: a
 * sentence with another percentage, a date of another round, the first half of a changed rule.
 */
export const laterQuestions: readonly OwnQuestion[] = [
  { q: 'how long does NUPRC have to answer an application', first: '90 days' },
  { q: 'wetin be the maximum size of a prospecting licence for deep offshore', first: '1,000' },
  { q: 'How soon must a discovery be reported?', first: '180 days' },
  { q: 'can NNPC take part in a concession, and up to how much', first: '60%' },
  { q: 'when should i apply to renew my mining lease', first: '12 months' },
  { q: 'can a mining lease be taken away if i stop producing', first: '180 days' },
  { q: 'is rent refunded when i give up an area', first: 'not refunded' },
  { q: 'waht was the last date to convert an OML', first: '16 February 2023' },
  { q: 'can a new marginal field still be declared', first: 'No new marginal fields' },
  {
    q: 'do i need approval to use my lease as security for a loan',
    first: 'consent of the Commission',
  },
  { q: 'what is the penalty for not delivering domestic gas', first: 'US$3.50' },
  { q: 'can flaring fines be deducted from tax', first: 'deducted for tax' },
  { q: 'must a decomissioning fund be held in Nigeria', first: 'held in Nigeria' },
  { q: 'penalty for abandoning a well without approval', first: 'US$1,000,000' },
  { q: 'are oil contracts confidential in Nigeria', first: 'not confidential' },
  { q: 'how many days do i get to respond to an administrative penalty', first: '30 days' },
  { q: 'gas royalty when the gas is used in Nigeria', first: '2.5%' },
  { q: 'does hydrocarbon tax apply to gas', first: 'does not apply to natural gas' },
  { q: 'when does an NMDPRA licence end', first: '31 December' },
  { q: 'can one company do upstream and downstream together', first: 'do not let one company' },
  { q: 'who issues the licence to establish a refinery', first: 'Minister issues it' },
  { q: 'how long before NMDPRA decide on my licence application', first: '90 days' },
  { q: 'can a common carrier sell its own gas', first: 'cannot supply gas' },
  { q: 'who can apply for a wholesale gas supply licence', first: 'producer' },
  {
    q: 'how much more does the commercial sector pay for gas than the power sector',
    first: 'US$0.50',
  },
  { q: 'when is the 0.5% levy due', first: '21 January 2027' },
  { q: 'how big can the strategic stock be', first: '60 days' },
  { q: 'where do i complain about a short pump', first: 'complaints' },
  { q: 'how long do host community trustees serve', first: 'four years' },
  { q: 'what share of the host community money goes to the reserve', first: '20%' },
  { q: 'can government sell NNPC shares', first: 'National Economic Council' },
  { q: 'what percentage goes to the Nigerian Content Development Fund', first: '1%' },
  { q: 'does the highest bidder win automatically', first: 'win' },
  { q: 'how many blocks can one company bid for', first: 'no more than two' },
  { q: 'when do they open the commercial bids', first: '7 May 2027' },
  {
    q: 'can i change my application after sending it',
    first: 'do not agree',
    says: ['change, replace or withdraw'],
  },
  { q: 'when is the host community trust report due to the regulator', first: '31 May 2027' },
  { q: 'next deadline for flare logs', first: '21 January 2027' },
  { q: 'when must NNPC publish its accounts', kind: 'not_covered' },
  { q: 'how much is the NMDPRA fine for selling adulterated fuel', kind: 'not_covered' },
  { q: 'how much did host communities receive last year', kind: 'not_covered' },
  { q: 'who is the current minister of petroleum', kind: 'not_covered' },
  { q: 'how much was the signature bonus for PPL 300-DO', kind: 'not_covered' },
  { q: 'What is the punishment for pipeline vandalism?', first: 'an offence' },
  { q: 'wetin be flash point', kind: 'not_covered' },
  { q: 'waht is a bill of lading', kind: 'not_covered' },
  { q: 'meaning of FOB', kind: 'not_covered' },
  { q: 'what does bopd stand for', first: 'barrels of oil per day' },
  { q: 'difference between OPL and OML', first: 'prospecting' },
  { q: 'what is a wildcat well', first: 'where none has been found' },
  { q: 'which block type has the fewest blocks', first: 'Frontier' },
  { q: 'how many deepwater blocks', first: blocksIn('Deep offshore') },
  { q: 'list shallow water blocks in the 2026 round', first: blocksIn('Shallow water') },
  { q: 'how many onshore mining leases are there in Nigeria', first: 'onshore' },
  { q: 'what deadlines are coming in january', first: 'January 2027' },
  { q: 'what is due in march 2027', first: 'March 2027' },
  { q: 'wen e go close, the bid round registration', first: '15 January 2027' },
  {
    q: 'who owns the seismic data from an exploration licence',
    first: 'belongs to the Commission',
  },
  { q: 'can the regulator seal my premises', first: 'seal' },
  { q: 'what does a host community lose if there is sabotage', first: 'cost of the repairs' },
  { q: 'how is a dispute with a host community settled', first: 'mediation' },
  { q: 'must a filling station publish its prices', first: 'must publish' },
  { q: 'who appoints the board of NNPC', first: 'President appoints' },
  { q: 'how much profit does NNPC keep', first: '20%' },
  { q: 'do refineries need a licence to export', first: 'wholesale supply licence' },
  { q: 'how many times can trustees be reappointed', first: 'once' },
  { q: 'can a licence be revoked for not paying tax', first: 'taxes' },
  { q: 'wetin go happen if i no pay the levy on time', first: '10%' },
  { q: 'how much is late payment on royalty', first: '10%' },
  { q: 'does the host community money come from capital spending', first: 'do not count' },
  { q: 'who approves pipeline tariffs', first: 'Authority' },
  { q: 'which companies must set up a decommissioning fund', says: ['holder'] },
  { q: 'can i use one application for a consortium of two companies', first: 'consortium' },
  { q: 'must the operator hold a minimum share of the consortium', first: '30%' },
  { q: 'how long after winning do I have to pay the signature bonus', first: '60 days' },
  { q: 'when will prequalified companies be told', first: '1 February 2027' },
  { q: 'deadline for host community annual report', first: '2027' },
  { q: 'when is petroleum tax return due', first: '2027' },
  { q: 'what must i file by 31 march', first: '31 March 2027' },
  { q: 'licence renewal deadline for NMDPRA', first: '1 December' },
  { q: 'midstream meaning', first: 'process' },
  { q: 'wat is AGO', first: 'diesel' },
  { q: 'wetin dem dey call dual purpose kerosene', first: 'kerosene' },
  { q: 'how many host community trusts have been set up', kind: 'not_covered' },
  { q: 'how much has NUPRC collected in signature bonuses', kind: 'not_covered' },
  { q: 'who is the CEO of NUPRC', kind: 'not_covered' },
  { q: 'how much did Nigeria earn from the 2025 licensing round', kind: 'not_covered' },
  { q: 'how long does it take to build a refinery', kind: 'not_covered' },
  { q: 'how much does it cost to drill a well onshore', kind: 'not_covered' },
  { q: 'when will petrol price go down', kind: 'not_covered' },
  { q: 'is Shell leaving Nigeria', kind: 'not_covered' },
  { q: 'when was NUPRC last audited', kind: 'not_covered' },
  { q: 'how much is the salary of a petroleum engineer', kind: 'not_covered' },
  { q: 'when did Dangote refinery get its licence', kind: 'not_covered' },
  { q: 'how many people died in pipeline explosions', kind: 'not_covered' },
  { q: 'what is the royalty rate in Ghana', kind: 'not_covered' },
  { q: 'how much tax did Chevron pay in 2025', kind: 'not_covered' },
  { q: 'how many blocks did TotalEnergies win', kind: 'not_covered' },
  { q: 'when does the 2027 licensing round start', kind: 'not_covered' },
  { q: 'what was the royalty rate in 2015', kind: 'not_covered' },
  { q: 'what is the penalty for not registering with CAC', kind: 'not_covered' },
  { q: 'when did the PIA start', first: 'August 2021' },
  { q: 'who gets the gas flaring fine money', first: 'Federation Account' },
  { q: 'do i lose my land if oil is found there', kind: 'not_covered' },
  { q: 'wetin be the punishment if person carry oil without licence', first: 'offence' },
  { q: 'can a community sue an oil company', kind: 'not_covered' },
  { q: 'what does the authority do with metering pumps', first: 'pump' },
  { q: 'can one company hold upstream and downstream licences', first: 'one company' },
  { q: 'whats a derogation in the PIA', kind: 'not_covered' },
  { q: 'what is sweet crude', first: 'sulphur' },
  { q: 'nigeria oil license round 2026 closing date', first: '2027' },
  { q: 'date for opening of commercial bid', first: '7 May 2027' },
  { q: 'when do technical bids get evaluated', first: '16 April' },
  { q: 'what is the next deadline', first: '2026' },
  { q: 'by when must the settlor report to NUPRC', first: '31 May 2027' },
  { q: 'when must royalty estimates be sent', first: '31 December 2026' },
  { q: 'is 20 january too late for the 0.5% levy', first: 'in time' },
  {
    q: 'how many offshore blocks are in the 2026 licensing round',
    first: blocksIn('Shallow water', 'Deep offshore'),
  },
  { q: 'names of frontier blocks', first: blocksIn('Frontier') },
  { q: 'is PPL 2A151 onshore', first: 'frontier' },
  { q: 'number of oil mining leases in shallow water', first: licences('OML', 'shelf') },
  { q: 'total oil and gas licences in Nigeria', first: licences(every) },
  { q: 'how many licences expire in 2028', first: cell('licences-by-expiry', '2028', 'licences') },
];

/** The texts, lists and tables come near these and have no answer to them. */
export const traps: readonly string[] = [
  // A figure is asked for. The texts speak of the words, and have other figures beside them.
  'crude oil production in June 2026 for royalty return',
  'crude oil production in June 2026 for light crude',
  'crude oil production in June 2026 for ndpc',
  'what was gas flared in June 2026 opening of the bids',
  'wholesale sales report crude oil production June 2026',
  'average oil production 2026 mmscf',
  'average oil production 2026 million cubic feet a day',
  'how much gas is flared by nnpc limited',
  'how much crude oil does nigeria produce from marginal fields',
  'how much crude oil does nigeria produce from reservoirs',
  'highest gas production signing bonus',
  'condensate production in marginal oil field',
  'condensate production in nnpc limited',
  'how many leases without production',
  'how many leases are in production',
  'how many licences did Shell get',
  'how many blocks did Shell win',
  'how much oil is in the onshore blocks',
  'how much does an onshore block cost',
  'how much is a mining lease',
  'how many oil leases are flaring',
  'what is the volume of gas in shallow water blocks',
  'how many blocks are in Bayelsa',
  'how many blocks were sold',
  'how many licences expired last year',
  'how many mining leases are held by NNPC',
  'how many OML in joint venture',
  'how many onshore leases in joint venture',
  'share of the top five terminals in 2019',
  'top five oil producers',
  'how many terminals does Nigeria have',
  'gas flaring from space by company',
  'how many licences expire before 2030',
  'how many licences expire after 2030',
  'which blocks are the biggest',
  'how many PPL are frontier',
  'is PPL 3012 a good investment',
  'what taxes are due in may',
  'when is NNPC result due',
  'deadline to pay salary',
  'when will fuel scarcity end',
  'when is the next OPEC meeting',
  'when is the next NUPRC licensing round after 2026',
];
