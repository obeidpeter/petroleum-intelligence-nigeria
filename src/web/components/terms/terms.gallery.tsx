import type { Entity } from '../../../shared/types.ts';
import type { GalleryEntry } from '../../gallery/entry.ts';
import type { Site } from '../../lib/site.ts';
import { ruleOf, rulesOf } from './rules.ts';
import { Terms } from './terms.tsx';

type Status = Entity.Source['terms']['status'];

const example = (site: Site, status: Status) => {
  const source = site.sources.find(({ terms }) => terms.status === status);
  return source ? <Terms rules={[ruleOf(source)]} /> : <p>No source has these terms now.</p>;
};

export default {
  title: 'Terms',
  about:
    'What the publisher allows, what this site does because of it, and when the terms were read. The words are from describeTerms() and labels.ts.',
  examples: [
    { name: 'An open licence', content: (site) => example(site, 'open-licence') },
    { name: 'In the words of the publisher', content: (site) => example(site, 'stated') },
    { name: 'No terms were found', content: (site) => example(site, 'not-found') },
    { name: 'Reuse is restricted', content: (site) => example(site, 'restricted') },
    { name: 'Nothing is taken from it', content: (site) => example(site, 'not-applicable') },
    {
      name: 'Several sources with the same terms',
      content: (site) => (
        <Terms rules={rulesOf(site, [...new Set(site.series.map(({ source }) => source))])} />
      ),
    },
  ],
} satisfies GalleryEntry;
