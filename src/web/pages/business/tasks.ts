// What readers want to do, in their own words, and the route that answers it. The records in data/
// hold the names of the businesses. A route that nobody has put here yet still gets a line.
import type { Query } from '../../../shared/links.ts';
import type { Site } from '../../lib/site.ts';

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
