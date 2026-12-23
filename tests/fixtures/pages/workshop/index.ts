// A page that only test builds have. It holds one of everything that the frame offers to pages, so
// that the tests of the frame do not depend on what the real pages happen to use.
import { NotFound, Redirect, type PageModule } from '../../../../src/web/lib/page.ts';
import { oneOf, readQuery, words } from '../../../../src/web/lib/query.ts';
import { WorkshopPage, type WorkshopProps } from './workshop.tsx';

export const tools = [
  { name: 'Hammer', group: 'hand' },
  { name: 'Handsaw', group: 'hand' },
  { name: 'Chisel', group: 'hand' },
  { name: 'Drill press', group: 'machine' },
  { name: 'Lathe', group: 'machine' },
  { name: 'Band saw', group: 'machine' },
];

const parameters = {
  q: words({ longest: 20 }),
  group: oneOf({
    what: 'group',
    options: { '': 'All groups', hand: 'Hand tools', machine: 'Machines' },
    usual: '',
  }),
};

export default {
  id: 'workshop',
  paths: ['/workshop', '/workshop/:id'],
  load({ site, params, query, form, today, fileSize }) {
    if (params['id'] === 'moved') return new Redirect('about');
    if (params['id'] === 'broken') throw new Error('A page that cannot be made');
    // Only the types stand in the way of this.
    if (params['id'] === 'careless') (site.states as unknown[]).sort();
    if (params['id'] && params['id'] !== 'machines') return new NotFound();
    const { values, notices } = readQuery(query, parameters);
    if (params['id']) values.group = 'machine';
    return {
      today,
      notices,
      ...values,
      note: form?.get('note') ?? undefined,
      total: tools.length,
      catalogueSize: fileSize('/data/v1/index.json'),
      found: tools.filter(
        ({ name, group }) =>
          name.toLowerCase().includes(values.q.toLowerCase()) &&
          (!values.group || group === values.group),
      ),
    };
  },
  head: ({ found }) => ({
    title: `Workshop for tests: ${found.length} tools`,
    description: `A page that only test builds have, with ${found.length} tools and one of everything.`,
  }),
  component: WorkshopPage,
  addresses: () => ['/workshop', '/workshop/machines'],
  examples: () => ['/workshop?q=saw', '/workshop?group=hand'],
  search: () =>
    tools.map(({ name }) => ({
      kind: 'Tool',
      name,
      aliases: [],
      to: 'about',
      text: `A ${name.toLowerCase()} </script><b>for tests</b>.`,
    })),
  acceptsForm: true,
} satisfies PageModule<WorkshopProps>;
