// Questions about business routes, permits, costs and fees, with what the reply has to say. The
// answers were worked out by hand from data/, for most of them before the code was written. An
// amount is named by its row in data/fees/ or by its place in data/routes/, so it follows the data.
//
//   LTE   nmdpra-fees-2024/second-13-1        a row of a fee table
//   lpg-distribution:startup.low              a field of a business route

export interface BusinessQuestion {
  ask: string;
  /** The routes that the reply is about. */
  routes?: readonly string[];
  /** Amounts that the reply gives. */
  amounts?: readonly string[];
  /** Amounts that answer another question, so they may not appear. */
  notAmounts?: readonly string[];
  /** Words that the reply has, in any case. */
  says?: readonly string[];
  /** Words that it may not have. */
  never?: readonly string[];
  /** Sources that it names. */
  cites?: readonly string[];
}

type More = Omit<BusinessQuestion, 'ask' | 'routes' | 'says'>;
const ask = (
  question: string,
  routes: string,
  says: readonly string[] = [],
  more: More = {},
): BusinessQuestion => ({
  ask: question,
  ...(routes ? { routes: routes.split(' ') } : {}),
  says,
  ...more,
});

const nmdpra = (...rows: string[]) => rows.map((row) => `nmdpra-fees-2024/${row}`);
const shop = 'lpg-distribution';
const plant = 'lpg-refilling-plant';
const station = 'filling-station';
const haulage = 'petroleum-haulage';
const cng = 'cng-refuelling';
const lube = 'lubricants-distribution';
const service = 'upstream-service-company';
const testing = 'inspection-and-calibration';
const repair = 'oilfield-equipment-maintenance';
const software = 'gas-logistics-software';
const startup = (route: string) => [`${route}:startup.low`, `${route}:startup.high`];
const working = (route: string) => [`${route}:workingCapital.low`, `${route}:workingCapital.high`];

/** How to begin, and what a route is. The reply has the cost and the permits in their order. */
export const starting = [
  ask('How do I start a cooking gas business?', shop, ['Category D', 'NMDPRA'], {
    amounts: startup(shop),
  }),
  ask('I want to sell cooking gas, where do I begin?', shop, ['Category D'], {
    amounts: startup(shop),
  }),
  ask('how person go take open gas shop', shop, ['Category D'], { amounts: startup(shop) }),
  ask('Starting an LPG retail outlet in Ibadan', shop, ['Category D', 'planning']),
  ask('I wan start cooking gas bizness, wetin I need?', shop, ['Category D']),
  ask('Tell me about the LPG distribution route', shop, ['repeat buyers'], {
    amounts: startup(shop),
  }),
  ask('how can i set up a gas refilling plant', plant, ['licence to establish', 'quote']),
  ask('I want to build a cooking gas plant, what do I need?', plant, [
    'licence to establish',
    'licence to construct',
    'licence to operate',
  ]),
  ask('steps to open an lpg filling plant', plant, ['licence to establish', 'pressure test']),
  ask('How do I open a petrol station?', station, ['licence to establish', 'quote'], {
    notAmounts: startup(shop),
  }),
  ask('I want to own a fuel station in Kaduna. How do I go about it?', station, [
    'licence to operate',
    'planning',
  ]),
  ask('what are the steps to become a petroleum marketer', station, ['licence to establish']),
  ask('Setting up a filling station: what is needed?', station, ['licence to construct']),
  ask('how do i start diesel haulage', haulage, ['MDOGISP', 'FRSC']),
  ask('I wan buy one petrol tanker put for road, how I go start?', haulage, ['FRSC']),
  ask('How do I go into fuel trucking?', haulage, ['NMDPRA', 'quote']),
  ask('starting a tanker business with one truck', haulage, ['MDOGISP']),
  ask('How do I open a CNG refuelling station?', cng, ['licence to establish', 'NMDPRA']),
  ask('i want to open a workshop that converts cars to cng', cng, ['NADDC', 'accredit']),
  ask('How to start a CNG conversion business in Lagos', cng, ['NADDC']),
  ask('How do I start selling engine oil?', lube, ['Lubricant Storage and Sales Licence']),
  ask('I want to become a lubricants distributor', lube, ['Storage and Sales', 'NMDPRA']),
  ask('hw do i start lube oil business', lube, ['Storage and Sales']),
  ask('How can my company start supplying oil companies?', service, ['NUPRC', 'NOGIC JQS']),
  ask('I want to become an oil and gas contractor', service, ['OGISP', 'NCDMB']),
  ask('how to set up an oil servicing company', service, ['NUPRC']),
  ask('How do I start a tank calibration company?', testing, ['Major', 'Specialised']),
  ask('starting an ndt company in port harcourt', testing, ['Specialised']),
  ask('How do I start an oilfield maintenance business?', repair, ['NUPRC'], {
    amounts: startup(repair),
  }),
  ask('Me and my friend want to repair pumps for oil companies, how do we begin?', repair, [
    'NUPRC',
  ]),
  ask('What is the gas delivery software business about?', software, ['deliveries'], {
    amounts: startup(software),
  }),
  ask('how do I start building an app for gas delivery', software, ['pilot'], {
    amounts: startup(software),
  }),
  ask('first step to open a filling station', station, ['Company registration', 'ROMS']),
  ask('I want to own a fuel station in Kaduna. How do I go about it?', station, [
    'Kaduna',
    'NMDPRA',
  ]),
  ask('How do I sell engine oil in Kano?', lube, ['Kano', 'NMDPRA prices four classes']),
];

/** Which licence or permit, from whom and in which order. */
export const permits = [
  ask('Which licence do I need to retail cooking gas?', shop, ['Category D', 'NMDPRA'], {
    cites: ['lpg-category-d'],
  }),
  ask('permit for gas shop', shop, ['Category D']),
  ask('What papers do I need to open a small cooking gas shop?', shop, ['CAC', 'Category D']),
  ask('Which approvals does an LPG shop need, in order?', shop, ['1.', 'Category D']),
  ask('Which licences does a petrol station need?', station, [
    'licence to establish',
    'licence to construct',
    'licence to operate',
  ]),
  ask('wetin be the licence wey I need to sell petrol', station, ['licence to operate', 'NMDPRA']),
  ask('What approvals do I need before building a filling station', station, [
    'licence to construct',
  ]),
  ask('Do I need an environmental assessment for a petrol station?', station, [
    '270,000 litres',
    'NMDPRA',
  ]),
  ask('which licence comes first for a filling station', station, ['licence to establish']),
  ask('What licences do i need for lpg plant', plant, [
    'licence to establish',
    'licence to construct',
    'licence to operate',
  ]),
  ask('Permits for a cooking gas refilling plant please', plant, ['licence to establish']),
  ask('Who approves an LPG refilling plant?', plant, ['NMDPRA']),
  ask('what permit does a petrol tanker need', haulage, ['MDOGISP', 'calibration']),
  ask('Which NMDPRA permit covers fuel haulage?', haulage, ['Major', 'Specialised']),
  ask('Does a fuel tanker need FRSC registration?', haulage, ['FRSC', 'safety unit']),
  ask('What licences does a CNG station need?', cng, ['licence to establish', 'NMDPRA']),
  ask('Which permit do I need for a CNG conversion workshop?', cng, ['NADDC', 'Specialised']),
  ask('licence for mother station', cng, ['licence to establish']),
  ask('What licence do I need to sell lubricants?', lube, ['Lubricant Storage and Sales Licence']),
  ask('Do I need a licence to import engine oil?', lube, ['import licence', 'US$50,000']),
  ask('permit for blending engine oil under my own brand', lube, ['approval', 'MANCAP']),
  ask('Which permits do I need to supply NNPC and Shell?', service, ['NUPRC', 'NMDPRA']),
  ask('What permit do I need to work for an upstream oil company', service, ['NUPRC']),
  ask('permit needed to supply goods to a refinery', service, ['NMDPRA']),
  ask('Do I need COREN for equipment maintenance?', repair, ['COREN', 'Major']),
  ask('Which permits do I need to calibrate meters?', testing, ['Specialised']),
  ask('What permit do I need to pressure test tanks at a filling station', testing, ['Major']),
  ask('Do I need a permit to calibrate tanker trucks?', testing, ['Major']),
  ask('Which NMDPRA permit does a gas delivery app need?', software, ['Specialised', 'Major']),
  ask('Do I need NOGIC JQS for my gas software?', software, ['tender']),
  ask('What is the order of permits for the software route?', software, ['data protection']),
  ask('Which licence do I need to distribute petroleum products?', '', ['wholesale supplier']),
  ask('who approves truck calibration', haulage, ['tank calibration', 'NMDPRA']),
  ask('what comes after licence to establish for a filling station', station, [
    'Licence to construct',
    'Licence to operate',
  ]),
  ask(
    'Good morning. I want to open a cooking gas shop in my area. Which licence do I need?',
    shop,
    ['Category D'],
  ),
  ask('How many permits does a filling station need?', station, ['LTE', 'LTC', 'LTO']),
  ask('What permits does an NDT company need?', testing, ['OGISP', 'MDOGISP']),
  ask('do I need NUPRC or NMDPRA permit to calibrate depot tanks', testing, ['MDOGISP']),
  ask('How can I secure a licence for my gas shop?', shop, ['Category D']),
];

/** How much a licence, a permit or another official charge is. */
export const fees = [
  ask('How much is the licence to establish a filling station?', station, ['NMDPRA'], {
    amounts: nmdpra('second-13-1'),
    notAmounts: nmdpra('second-13-2'),
    cites: ['nmdpra-fees-regulations-2024'],
  }),
  ask('what does the LTC for a petrol station cost', station, [], {
    amounts: nmdpra('second-13-2'),
  }),
  ask('licence to operate fee for a filling station', station, ['20,000 litres', 'further'], {
    amounts: nmdpra('second-13-3a-t1', 'second-13-3a-t2'),
  }),
  ask('How much is the licence to operate for a station with 40,000 litres of storage?', station, [
    '₦150,000',
  ]),
  ask('How much do they charge to calibrate a filling station tank?', station, ['per tank'], {
    amounts: nmdpra('second-13-7'),
  }),
  ask('How much are the NMDPRA fees for a filling station?', station, ['establish', 'operate'], {
    amounts: nmdpra('second-13-1', 'second-13-2'),
  }),
  ask('licence to establish fee for a 30 tonne lpg plant', plant, ['10.1 to 60 tonnes'], {
    amounts: nmdpra('second-16-1-t3'),
    notAmounts: nmdpra('second-16-1-t4'),
  }),
  ask('How much is the licence for an LPG refilling plant?', plant, ['0.1 to 5', '60.1 to 300'], {
    amounts: nmdpra('second-16-1-t1', 'second-16-1-t2', 'second-16-1-t3', 'second-16-1-t4'),
  }),
  ask('how much to bury gas tank for lpg plant', plant, ['buried'], {
    amounts: nmdpra('second-16-6'),
  }),
  ask('fee for calibration of dispenser at lpg refilling plant', plant, [], {
    amounts: nmdpra('second-16-7'),
  }),
  ask('What does the certificate of registration for a gas shop cost?', shop, ['two years'], {
    amounts: nmdpra('second-21-3'),
  }),
  ask('category d licence fee', shop, ['500 k'], { amounts: nmdpra('second-21-4') }),
  ask('How much be licence for cooking gas shop', shop, ['Category D'], {
    amounts: nmdpra('second-21-3', 'second-21-4'),
    notAmounts: startup(shop),
  }),
  ask('mother station licence to operate price', cng, [], {
    amounts: nmdpra('second-17a-3'),
    notAmounts: nmdpra('second-17b-1'),
  }),
  ask('How much is the licence to establish a CNG station?', cng, ['mother station'], {
    amounts: nmdpra('second-17b-1', 'second-17a-1'),
  }),
  ask('what does the CNG conversion workshop permit cost', cng, ['Specialised'], {
    amounts: ['nmdpra-service-permits/specialized-category-fee'],
  }),
  ask('How much is the lubricant retailer licence?', lube, ['E-R1', 'E-R4', 'processing'], {
    amounts: nmdpra('second-2-13', 'second-2-16'),
    notAmounts: nmdpra('second-2-9'),
  }),
  ask('E-D2 licence fee', lube, ['E-D2', '₦200,000'], {
    amounts: nmdpra('second-2-10', 'second-2-10-processing'),
    notAmounts: nmdpra('second-2-11'),
  }),
  ask('How much do I pay for the licences for a lubricant blending plant?', lube, ['US$1,500'], {
    amounts: nmdpra('second-2-1', 'second-2-2', 'second-2-3-processing'),
  }),
  ask('How much is the NMDPRA permit for fuel haulage?', haulage, ['Major', 'Specialised'], {
    amounts: [
      'nmdpra-service-permits/major-category-fee',
      'nmdpra-service-permits/specialized-category-fee',
    ],
  }),
  ask('cost of calibrating one truck', haulage, [], { amounts: nmdpra('third-8') }),
  ask('how much is the leak test for a tanker', haulage, ['as required'], {
    amounts: nmdpra('fourth-4-8-downstream'),
  }),
  ask('NUPRC general category fee', '', ['General'], {
    amounts: [
      'nuprc-service-permits/general-category-fee',
      'nuprc-service-permits/general-category-service-charge',
    ],
    cites: ['nuprc-fees'],
  }),
  ask('How much is an NMDPRA service permit?', '', ['General', 'Major', 'Specialised'], {
    amounts: [
      'nmdpra-service-permits/general-category-fee',
      'nmdpra-service-permits/major-category-fee',
      'nmdpra-service-permits/specialized-category-fee',
    ],
    notAmounts: ['nuprc-service-permits/specialized-category-fee'],
  }),
  ask('how much is ogisp specialised', '', ['NUPRC'], {
    amounts: ['nuprc-service-permits/specialized-category-fee'],
    notAmounts: ['nmdpra-service-permits/major-category-fee'],
  }),
  ask('Does NCDMB charge for the equipment certificate?', '', ['no fee'], {
    cites: ['ncdmb-sla-2026'],
  }),
  ask('How much is it to reserve a company name at CAC?', '', ['name'], {
    amounts: ['cac-fees-2025/company-1-small'],
  }),
  ask('CAC fee for a company with 5 million share capital', '', ['₦50,000', 'share capital']),
  ask('How much is data protection registration?', '', ['level'], {
    amounts: [
      'ndpc-registration-2024/ordinary-high-level',
      'ndpc-registration-2024/extra-high-level',
      'ndpc-registration-2024/ultra-high-level',
    ],
  }),
  ask('How much is the petroleum product distribution licence?', '', ['litre', 'kg'], {
    amounts: nmdpra('second-21-1-t1', 'second-21-1-t2'),
  }),
  ask('How much is the lubricant import licence processing fee?', lube, ['US$1,000'], {
    amounts: nmdpra('second-6-6-processing'),
  }),
  ask('how much be decommissioning plan for filling station', station, ['as per requirement'], {
    amounts: nmdpra('fourth-4-5-downstream'),
  }),
  // 100,000 + 3 x 50,000.
  ask('what be the price of LTO for petrol station wey get 80,000 litres tank', station, [
    '₦250,000',
  ]),
  ask('LTE fee for 100 tonne gas refilling plant', plant, ['60.1 to 300 tonnes'], {
    amounts: nmdpra('second-16-1-t4'),
    notAmounts: nmdpra('second-16-1-t3'),
  }),
  ask('fees for a 7000 kg lpg plant', plant, ['5.1 to 10 tonnes'], {
    amounts: nmdpra('second-16-1-t2'),
    notAmounts: nmdpra('second-16-1-t4'),
  }),
  ask('how much to renew a 40 tonne LPG plant licence', plant, ['₦350,000', 'two years'], {
    never: ['Licence to establish, plant'],
  }),
  ask('Which agency gives the licence for a petrol station and what is the price?', station, [
    'Official fees of NMDPRA',
  ]),
  ask('OGISP and MDOGISP price', '', ['₦500,000 at a time'], {
    amounts: [
      'nuprc-service-permits/major-category-fee',
      'nmdpra-service-permits/major-category-fee',
    ],
  }),
  ask('what is the cheapest lubricant licence', lube, ['E-R4', 'together ₦20,000']),
  ask('How much for lubricant retailer licence', lube, ['before the processing fee']),
  ask('fee to transfer a filling station licence to new owner', station, ['₦500,000', '5%']),
  ask('Which licence do I need before I build a CNG station and what does each cost?', cng, [
    'US$',
    'mother station',
  ]),
  ask('fee for petrol station with 3 tanks', station, ['₦30,000', 'official fees, each']),
];

/** What ends, what comes back every year and what a renewal costs. */
export const renewals = [
  ask('How long is a filling station licence valid?', station, ['31 December', '30 days']),
  ask('When does my petrol station licence expire?', station, ['31 December']),
  ask('How often do I renew the licence to operate a gas plant?', plant, ['two years']),
  ask('What do I pay every year for a filling station?', station, ['31 December', 'renewal']),
  ask('how much is renewal of licence to operate for filling station', station, ['₦5,000']),
  ask('Does the Category D licence expire?', shop, ['31 December']),
  ask('how long e dey take before cooking gas shop licence finish', shop, ['31 December']),
  ask('How long does the certificate of registration for a gas shop last?', shop, [
    'One or two years',
  ]),
  ask('How long is an NMDPRA service permit valid?', '', ['one year', '30 days']),
  ask('how long is a service permit valid', '', ['OGISP', 'MDOGISP', 'one year']),
  ask('Do I renew my OGISP every year?', '', ['one year']),
  ask('how long does ogisp last', '', ['one year']),
  ask('validity of MDOGISP', '', ['one year']),
  ask('How long is the MISTDO certificate valid?', '', ['two years']),
  ask('When should I apply to renew my filling station licence?', station, ['30 days']),
  ask('what happens if i renew my station licence late', station, ['31 March']),
  ask('How long does the NCEC certificate last?', '', [
    'Two years for manufacturing',
    'One year for',
  ]),
  ask('Is the lubricant licence paid every year?', lube, ['31 December']),
  ask('Yearly costs of a lubricants distribution licence', lube, ['31 December']),
  ask('Do I have to register with the data protection commission every year?', '', [
    'lowest level',
  ]),
  ask('How long is a CNG station licence valid?', cng, ['31 December']),
  ask('What comes back every year for a haulage company?', haulage, ['one year']),
  ask('how long is the haulage permit valid', haulage, ['one year']),
  ask('When does the permit of a service company run out?', service, ['one year']),
  ask('How often must a lubricants company renew?', lube, ['31 December']),
  ask('How long is a tanker calibration valid?', haulage, ['Not stated']),
  ask('How long does a SON product registration last?', lube, ['one year']),
  ask('MANCAP certificate validity', lube, ['three years']),
  ask('How early can I renew my NCEC?', '', ['30 days before']),
  ask('Which permits of an LPG plant need renewal?', plant, ['two years']),
  ask('Does a calibration company renew its permit yearly?', testing, ['one year']),
  ask('licence to construct filling station expires when?', station, ['31 December', 'new year']),
  ask('What comes back every year for a gas shop and how much is it?', shop, ['a year'], {
    never: ['share capital'],
  }),
];

/** What a whole route costs, one part of it, and what the amounts are. */
export const capital = [
  ask('How much money do I need to open a cooking gas shop?', shop, ['allowance'], {
    amounts: [...startup(shop), ...working(shop)],
  }),
  ask('capital for gas business', shop, [], { amounts: startup(shop) }),
  ask('How much capital for oilfield maintenance?', repair, [], {
    amounts: [...startup(repair), ...working(repair)],
  }),
  ask('What will it cost me to build gas delivery software?', software, ['allowance'], {
    amounts: startup(software),
  }),
  ask('start up cost of gas logistics softwear', software, [], { amounts: startup(software) }),
  ask('How much does it cost to build a petrol station?', station, ['No total', 'quote'], {
    notAmounts: startup(shop),
  }),
  ask('How much money fit open filling station?', station, ['No total']),
  ask('how much does it cost to buy a fuel tanker', haulage, ['quote', 'three sellers'], {
    notAmounts: nmdpra('third-8'),
  }),
  ask('How much capital do I need for fuel haulage?', haulage, ['No total', 'quote']),
  ask('how much to start a cng station', cng, ['quote']),
  ask('Cost of starting a lubricants distribution business', lube, ['No total', 'quote']),
  ask('How much does it cost to set up a calibration company?', testing, ['No total', 'quote']),
  ask('What capital does an oil service company need?', service, ['No total', 'quote']),
  ask('How much is a gas refilling plant?', plant, ['No total', 'quote'], {
    notAmounts: startup(shop),
  }),
  ask('How much working capital does gas software need?', software, ['three months'], {
    amounts: working(software),
    notAmounts: startup(software),
  }),
  ask('What is working capital for oilfield maintenance based on?', repair, ['two months'], {
    amounts: working(repair),
  }),
  ask('How much should I budget for training and safety in an LPG shop?', shop, ['allowance'], {
    amounts: [`${shop}:costs.2.low`, `${shop}:costs.2.high`],
    notAmounts: startup(shop),
  }),
  ask('What will the premises of a gas shop cost?', shop, [], {
    amounts: [`${shop}:costs.0.low`, `${shop}:costs.0.high`],
  }),
  ask('how much to budget for spares in the maintenance business', repair, [], {
    amounts: [`${repair}:costs.3.low`, `${repair}:costs.3.high`],
  }),
  ask('How much is the prototype for the gas software?', software, [], {
    amounts: [`${software}:costs.0.low`, `${software}:costs.0.high`],
  }),
  ask('Breakdown of the startup cost of LPG distribution', shop, ['Premises', 'cylinders'], {
    amounts: [`${shop}:costs.0.low`, `${shop}:costs.1.low`, `${shop}:costs.3.high`],
  }),
  ask('What does the LPG estimate not include?', shop, ['land purchase', 'delivery fleet']),
  ask('What is not included in the software estimate?', software, ['no fleet']),
  ask('Are these costs official?', '', ['allowance', 'fee']),
  ask('Where do your cost figures come from?', '', ['allowance', 'schedule']),
  ask('Which costs of a filling station need a quote?', station, ['Land', 'pumps']),
  ask('How much is land for a filling station?', station, ['quote', 'landowner'], {
    notAmounts: nmdpra('second-13-1'),
  }),
  ask('How much are CNG conversion kits?', cng, ['quote', 'SON']),
  ask('insurance cost for a fuel tanker', haulage, ['quote', 'broker']),
  ask('Why is there no total for a filling station?', station, ['land', 'local quotes']),
  ask('How much does the first stock of petrol cost for a new station?', station, ['quote']),
  ask('How much does it cost to establish a filling station?', station, ['no total']),
  ask('how much to construct a CNG station', cng, ['no total']),
];

/** More than one route: the list, the cheapest, a budget, two of them side by side. */
export const choosing = [
  ask('What businesses can I start in oil and gas?', '', ['LPG distribution', 'Lubricants']),
  ask('List all the business routes', '', ['CNG refuelling', 'Petroleum product haulage']),
  ask('How many business routes are there on this site?', '', ['ten']),
  ask('which businesses una get for here', '', ['LPG distribution']),
  ask('What downstream businesses do you describe?', '', ['Lubricants distribution'], {
    never: ['Oilfield equipment maintenance'],
  }),
  ask('Which upstream business routes are there?', '', ['Oil and gas service company'], {
    never: ['LPG distribution'],
  }),
  ask('Which business is cheapest to start?', software, ['quote'], { amounts: startup(software) }),
  ask('lowest capital business route', software, [], { amounts: startup(software) }),
  ask('Which one of the routes costs the most?', shop, ['quote'], { amounts: startup(shop) }),
  ask('Which business needs the most capital?', shop, [], { amounts: startup(shop) }),
  ask('Rank the routes by startup cost', '', ['quote'], {
    amounts: [...startup(software), ...startup(repair), ...startup(shop)],
  }),
  ask('Which business can I start with 3 million naira?', software, ['working capital']),
  ask('I have ₦10m. Which oil and gas business can I afford?', `${software} ${repair}`, []),
  ask('business to start with 20 million', `${software} ${repair} ${shop}`, []),
  ask('What can I start with 500k?', '', ['none']),
  ask('Can I start LPG distribution with 10 million naira?', shop, [], {
    amounts: [...startup(shop), ...working(shop)],
  }),
  ask('Is 2 million enough for the gas software business?', software, [], {
    amounts: startup(software),
  }),
  ask('I get 30 million naira, e fit carry cooking gas business?', shop, [], {
    amounts: startup(shop),
  }),
  ask('Is ₦50m enough for a filling station?', station, ['No total'], {
    never: ['is enough'],
  }),
  ask('Compare LPG distribution and oilfield maintenance', `${shop} ${repair}`, [], {
    amounts: [...startup(shop), ...startup(repair)],
  }),
  ask('Which is cheaper, gas software or LPG shop?', `${software} ${shop}`, [], {
    amounts: [...startup(software), ...startup(shop)],
  }),
  ask('LPG distribution versus filling station, which costs more?', `${shop} ${station}`, [
    'no total',
  ]),
  ask('Difference in startup cost between oilfield maintenance and gas software', '', [], {
    amounts: [...startup(repair), ...startup(software)],
  }),
  ask('Filling station or petroleum haulage, which one is better?', `${station} ${haulage}`, [], {
    never: ['you should', 'better than'],
  }),
  ask('Which route has the lowest working capital?', software, [], {
    amounts: working(software),
  }),
  ask('What is the second cheapest business to start?', repair, [], { amounts: startup(repair) }),
  ask('Which of the business routes have no total cost?', '', ['Petrol and diesel filling']),
  ask('Which routes need an NCDMB certificate?', '', ['Oil and gas service company']),
  ask('What gas businesses are there?', '', ['LPG distribution', 'CNG refuelling']),
  ask('cheapest between lpg shop and engine oil shop', `${shop} ${lube}`, ['no total']),
  ask('How much cheaper is software than LPG distribution to start?', `${software} ${shop}`, []),
  ask(
    'If I open a gas shop and a filling station, how much do I need?',
    `${shop} ${station}`,
    ['no total'],
    { amounts: startup(shop) },
  ),
  ask('cheapest oil and gas business', software, ['lowest'], { amounts: startup(software) }),
  ask(
    'compare the ranges of start up cost for gas software and gas shop',
    `${software} ${shop}`,
    [],
    {
      amounts: [...startup(software), ...startup(shop)],
    },
  ),
];

/** Rules, penalties and "can I": the sentence that answers, with its conditions. */
export const conditions = [
  ask('What is the penalty for selling petrol without a licence?', station, [
    '₦2,000,000',
    '₦50,000,000',
  ]),
  ask('fine for building filling station without approval', station, ['₦10,000,000']),
  ask('What happens if I bury a petrol tank without approval?', station, ['₦500,000']),
  ask('Can I sell cooking gas without a licence?', shop, ['₦50,000,000']),
  ask('What if I store more than 500 kg of cooking gas?', shop, ['500 kilograms']),
  ask('Can I refill cylinders in my gas shop?', shop, ['filling plant']),
  ask('penalty for diverting fuel', haulage, ['₦5,000,000']),
  ask('Can tankers transfer fuel from one truck to another on the road?', haulage, ['₦10,000,000']),
  ask('Does a haulage company need a distribution licence?', haulage, ['₦0.50']),
  ask('How near can a petrol station be to a school?', station, ['no distance']),
  ask('Are NMDPRA fees refundable?', '', ['not refund']),
  ask('Can I get a refund if my licence is refused?', '', ['not refund']),
  ask('Can I pay NMDPRA dollar fees in naira?', '', ['Central Bank rate']),
  ask('Who must take the MISTDO training?', '', ['People who work at', 'employer']),
  ask('What if my staff are not trained in safety at the filling station?', station, [
    '₦2,000,000',
  ]),
  ask('Can a business name be used for the Specialised category?', '', [
    'not accepted for the Specialised category',
  ]),
  ask('Can an agent apply for my NCEC?', '', ['does not accept applications made by agents']),
  ask('Does rented equipment count for the NCDMB equipment certificate?', '', ['does not count']),
  ask('Can a foreign company get an NCEC?', '', ['51%']),
  ask('What is deducted for the Nigerian Content Development Fund?', '', ['1%']),
  ask('penalty for working without a service permit', '', ['₦1,000,000', 'one year']),
  ask('What is the fine for importing lubricants without a licence?', lube, ['US$50,000']),
  ask('penalty for selling lubricants without licence', lube, ['₦200,000', '₦100,000']),
  ask('Can I refill branded engine oil containers?', lube, ['Do not refill']),
  ask('Can I convert my car to CNG at any workshop?', cng, ['accredited']),
  ask('What is the penalty for running a CNG station without a licence to operate?', cng, [
    '₦2,000,000',
  ]),
  ask('What is the data protection fine for my gas app?', software, ['₦10,000,000']),
  ask('How soon must I report a gas leak at my gas shop?', shop, ['24 hours']),
  ask('How long do I have to report a fire at my filling station?', station, ['24 hours']),
  ask('Do small shops pay the environmental remediation fund?', '', ['remediation fund']),
  ask('What is the transfer fee if I buy an existing filling station?', station, [
    '₦500,000',
    '5%',
  ]),
  ask('Does a depot tank count as Major or Specialised?', testing, ['Major', 'Specialised']),
  ask('is a filling station licence transferable', station, ['consent']),
  ask('distance between two filling stations', station, ['no distance']),
  ask('Do I need insurance for a tanker business', haulage, ['insurance broker']),
  ask('is the licence for a gas plant different from the one for a gas shop', shop, [
    'separate approvals',
  ]),
];

/** One part of a route: customers, demand, equipment, safety, risks. */
export const steps = [
  ask('Who buys from a small LPG distributor?', shop, ['restaurants']),
  ask('customers for gas logistics software', software, ['distributors']),
  ask('Who are the customers of a filling station?', station, ['generators']),
  ask('Who will buy my engine oil?', lube, ['Workshops']),
  ask('who go patronise CNG conversion workshop', cng, ['fleet owners']),
  ask('How do I check demand for a filling station?', station, ['seven days']),
  ask('How can I test the market before opening a gas shop?', shop, ['ten nearby households']),
  ask('How do I know if there is enough demand for engine oil in my area?', lube, [
    'twenty buyers',
  ]),
  ask('What equipment does a filling station need?', station, ['calibration charts', 'pumps']),
  ask('tools for lubricant distribution', lube, ['drum trolley']),
  ask('What equipment do I need for calibration work?', testing, ['Reference standards']),
  ask('Equipment for CNG station', cng, ['compressor']),
  ask('What safety rules apply to a filling station?', station, ['24 hours', 'fire equipment']),
  ask('safety requirements for fuel tankers', haulage, ['certified fit', 'thunderstorm']),
  ask('How do I keep a lubricants store safe?', lube, ['ignition']),
  ask('How do I get my first customer for fuel haulage?', haulage, ['one station owner']),
  ask('how to find first client for oilfield maintenance', repair, ['prime contractor']),
  ask('First customer for a calibration company', testing, ['one owner of several sites']),
  ask('What should I do before I buy a truck for haulage?', haulage, ['in writing']),
  ask('What should I check before I rent a store for engine oil?', lube, [
    'written distributor offer',
  ]),
  ask('What are the risks of a filling station?', station, ['Half of the expected litres']),
  ask('When should I not start an LPG shop?', shop, ['delivered price']),
  ask('What can go wrong with petroleum haulage?', haulage, ['breakdown']),
  ask('Reasons not to start a CNG business', cng, ['gas supply offer']),
  ask('What partners do I need for gas software?', software, ['dispatcher']),
  ask('What must I do for safety as a service company?', service, [
    'health, safety and environment policy',
  ]),
  ask('How do I prepare to launch oilfield equipment maintenance?', repair, ['capability pack']),
  ask('How do I use the map for the haulage business?', haulage, ['depots']),
  ask('Who should I sell calibration services to?', testing, ['Filling stations']),
  ask('What equipment for petrol tanker business', haulage, ['spill kit']),
  ask('How do I make sure a gas shop is safe?', shop, ['fire']),
  ask('what must be ready before I launch a gas shop', shop, ['in writing']),
  ask('is lpg distribution risky', shop, ['Do not start']),
];

/**
 * Questions that look like the ones above and ask for something the routes do not say. No reply is
 * about a route.
 */
export const nearMisses: readonly string[] = [
  'How much is petrol in Kano?',
  'How much is a litre of diesel today?',
  'How much does 12.5 kg of cooking gas cost?',
  'How much profit does a filling station make?',
  'Is petroleum haulage profitable?',
  'How long does NMDPRA take to approve a filling station?',
  'Can I get a loan to open a gas shop?',
  'How do I start a modular refinery?',
  'What licence do I need to import petrol?',
  'How much is a licence to import diesel?',
  'How much is an oil prospecting licence?',
  'How much is the signature bonus for a block?',
  'What is the fee to bid in the licensing round?',
  'How much is the gas flaring penalty?',
  'How much gas does Nigeria produce?',
  'How much crude oil did Nigeria export in June 2026?',
  'Who sells LPG in bulk around Aba?',
  'How many filling stations are in Lagos?',
  'How much petrol did Nigeria import in June 2026?',
  'How much are oil royalties?',
  'How much is a depot licence?',
  'How much is a licence for a refinery?',
  'How much is a pipeline licence?',
  'How much tax does an oil company pay?',
  'What is the salary of a tanker driver?',
  'How much does a filling station attendant earn?',
  'Which oil company pays the most?',
  'How much does it cost to drill an oil well?',
  'How much does it cost to produce a barrel of oil?',
  'How much did the Dangote refinery cost?',
  'What is the price of an oil tanker ship?',
  'How much is a gas cylinder?',
  'What does NMDPRA charge for depots?',
  'How much is a jetty licence?',
  'fee for coastal vessel licence',
  'How much does a drilling rig cost?',
  'marginal field licence fee',
  'signature bonus amount',
  'What royalty do petrol stations pay?',
  'how much did Nigeria spend on petrol subsidy',
  'which company has the most filling stations',
  'who owns the biggest LPG plant',
  'how much LPG does a refilling plant sell',
  'number of licensed LPG plants',
  'import licence for petrol',
  'petrol import permit cost',
  'IPMAN membership fee',
  'Mobil filling station franchise cost',
  'How long does SON certification take',
  'How much is a fire service certificate?',
  'how long to build a filling station',
  'Which agency dey in charge of filling stations?',
  'Is the NUPRC permit cheaper than the NMDPRA permit?',
  'which business needs no licence',
  'do I need a permit to work before entering a tank',
  'What is the host community trust fund under the PIA?',
  'Where is the ANOH gas plant and who owns it?',
  'oben gas plant capacity',
  'Show me filling stations in Ikeja',
  'How often is the oil data published?',
  'Who publishes cooking gas prices?',
  'how much to convert my car to CNG',
];
