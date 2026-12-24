// What readers want to do, in their own words, and the route that answers it. The records in data/
// hold the names of the businesses. A route that nobody has put here yet still gets a line.
import type { Query } from '../../../shared/links.ts';
import type { RecordOf, Site } from '../../lib/site.ts';

interface Task {
  /** What comes after "I want to". */
  label: string;
  route: string;
  /** The answers to begin with, for a route that covers several businesses. */
  picked?: Query;
}

export interface TaskGroup {
  title: string;
  /** What kind of permission it takes. */
  note: string;
  tasks: readonly Task[];
}

const groups: readonly TaskGroup[] = [
  {
    title: 'Sell fuel, gas or lubricants',
    note: 'It takes a licence for the site or the product.',
    tasks: [
      { label: 'Open a filling station for petrol and diesel', route: 'filling-station' },
      { label: 'Sell cooking gas in filled cylinders', route: 'lpg-distribution' },
      { label: 'Build a plant that refills gas cylinders', route: 'lpg-refilling-plant' },
      {
        label: 'Open a station that sells CNG to vehicles',
        route: 'cng-refuelling',
        picked: { business: 'retail-station' },
      },
      { label: 'Sell engine oil and other lubricants', route: 'lubricants-distribution' },
    ],
  },
  {
    title: 'Carry fuel, or convert vehicles',
    note: 'It takes a permit for the company, and more for each truck or workshop.',
    tasks: [
      { label: 'Carry petrol and diesel by tanker truck', route: 'petroleum-haulage' },
      {
        label: 'Convert vehicles to run on CNG',
        route: 'cng-refuelling',
        picked: { business: 'workshop' },
      },
    ],
  },
  {
    title: 'Work for oil and gas companies',
    note: 'It takes a service permit, in the category of the work.',
    tasks: [
      { label: 'Supply goods, staff or services', route: 'upstream-service-company' },
      { label: 'Repair and maintain equipment', route: 'oilfield-equipment-maintenance' },
      { label: 'Inspect, test or calibrate equipment', route: 'inspection-and-calibration' },
      { label: 'Write software for gas distributors', route: 'gas-logistics-software' },
    ],
  },
];

/** What a reader sells, to whom, in words that need no trade: the start of the page of a business. */
interface Opening {
  /** With the name of the trade in brackets when the words differ from it. */
  title: string;
  sentence: string;
}

const openings: Readonly<Record<string, Opening>> = {
  'filling-station': {
    title: 'Open a petrol and diesel filling station',
    sentence: 'You sell petrol and diesel by the litre to drivers, from a site of your own.',
  },
  'lpg-distribution': {
    title: 'Sell cooking gas in cylinders (LPG distribution)',
    sentence: 'You sell filled cylinders of cooking gas to households and food businesses.',
  },
  'lpg-refilling-plant': {
    title: 'Refill cooking gas cylinders (LPG refilling plant)',
    sentence: 'You buy cooking gas in bulk and fill the cylinders of customers by weight.',
  },
  'cng-refuelling': {
    title: 'Refuel vehicles with CNG, or convert them to it',
    sentence:
      'You sell compressed natural gas to drivers and vehicle fleets, or fit vehicles to run on it.',
  },
  'lubricants-distribution': {
    title: 'Sell engine oil and other lubricants',
    sentence: 'You buy lubricants from a supplier and sell them to shops, workshops and fleets.',
  },
  'petroleum-haulage': {
    title: 'Carry petrol and diesel by tanker truck (petroleum haulage)',
    sentence: 'You carry fuel from depots to licensed buyers and earn a fee for the transport.',
  },
  'upstream-service-company': {
    title: 'Supply goods, staff or services to oil and gas companies',
    sentence:
      'You sell a product or a service to the companies that produce, process or move oil and gas.',
  },
  'oilfield-equipment-maintenance': {
    title: 'Repair and maintain oilfield equipment',
    sentence: 'You repair equipment on a bench for oil and gas companies and their contractors.',
  },
  'inspection-and-calibration': {
    title: 'Inspect, test or calibrate petroleum equipment',
    sentence:
      'You check equipment for filling stations, depots, plants or producers, and certify the result.',
  },
  'gas-logistics-software': {
    title: 'Write delivery software for gas distributors',
    sentence: 'You sell licensed gas distributors a way to check deliveries against invoices.',
  },
};

/** A route that nobody has put here yet has its name and its own first sentence. */
export const openingOf = ({
  id,
  name,
  promise,
}: Pick<RecordOf<'routes'>, 'id' | 'name' | 'promise'>): Opening =>
  openings[id] ?? { title: name, sentence: promise };

/** The groups with the routes that exist. A route without words of its own comes at the end. */
export function tasksOf(site: Site): TaskGroup[] {
  const placed = groups.map((group) => ({
    ...group,
    tasks: group.tasks.filter(({ route }) => site.find('routes', route)),
  }));
  const known = new Set(placed.flatMap(({ tasks }) => tasks.map(({ route }) => route)));
  const others = site.routes.filter(({ id }) => !known.has(id));
  return [
    ...placed.filter(({ tasks }) => tasks.length),
    ...(others.length
      ? [
          {
            title: 'Something else',
            note: 'The page of the business says what it takes.',
            tasks: others.map(({ id, name }) => ({ label: name, route: id })),
          },
        ]
      : []),
  ];
}
