import { oncePer } from '../../../shared/once.ts';
import { firstSentence, shorten, toDescription, toTitle } from '../../lib/text.ts';
import { citedSource, listedSource } from '../../lib/cites.ts';
import { NotFound, type PageModule, type PageRequest } from '../../lib/page.ts';
import { readQuery } from '../../lib/query.ts';
import type { Site } from '../../lib/site.ts';
import { unitNamed, units, type UnitId } from './conversion.ts';
import { GlossaryPage, type GlossaryProps } from './glossary.tsx';
import { categories, conversion, filters } from './parameters.ts';
import { TermPage, type TermProps } from './term.tsx';
import { usesOf } from './uses.ts';

type Props = ({ page: 'list' } & GlossaryProps) | ({ page: 'term' } & TermProps);

/** How the site search calls these pages. */
const kind = 'Term';

const byName = oncePer((site: Site) =>
  [...site.glossary].sort((a, b) => a.term.localeCompare(b.term, 'en')),
);

function loadList({ site, query, find }: PageRequest): GlossaryProps {
  const { values, notices } = readQuery(query, { ...filters, ...conversion });
  const { q, category, amount, unit } = values;
  const inCategory = ({ category: own }: Site['glossary'][number]) => !category || own === category;

  // The site search ranks the terms and forgives small mistakes in the spelling.
  const { entries, readAs } = q ? find(q, { kind }) : {};
  const matching = entries ? entries.map(({ to }) => termOf(site, to)) : byName(site);
  const found = matching.filter(inCategory);
  const named = unitNamed(q);
  return {
    q,
    category,
    notices,
    readAs: found.length ? readAs : undefined,
    total: site.glossary.length,
    elsewhere: matching.length - found.length,
    inConverter: named && units[named].many,
    terms: found.map(({ id, term, definition }) => ({
      id,
      term,
      meaning: firstSentence(definition),
    })),
    converter: {
      amount,
      unit: unit as UnitId,
      filters: { q, category },
      sources: {
        factors: citedSource(site, {
          source: 'usgs-energy-abbreviations',
          locator: 'Pages CF-4 and CF-5',
        }),
        standardFoot: citedSource(site, {
          source: 'pia-2021',
          locator: 'Section 318, interpretation',
        }),
        densities: citedSource(site, { source: 'jodi-oil-manual', locator: 'Table A2.5' }),
      },
    },
  };
}

const termOf = (site: Site, to: string) => site.get('glossary', to.split('/')[1] ?? '');

function loadTerm(site: Site, id: string): TermProps | NotFound {
  const term = site.find('glossary', id);
  if (!term) return new NotFound();
  const { definition, category, example, related, cites } = term;
  const meaning = firstSentence(definition);
  return {
    term: term.term,
    meaning,
    more: definition.slice(meaning.length).trim(),
    example,
    category: { id: category, label: categories[category] },
    related: related.map((other) => ({
      to: `glossary/${other}`,
      label: site.get('glossary', other).term,
    })),
    sources: cites.map((cite) => listedSource(site, cite)),
    uses: usesOf(site, term),
  };
}

export default {
  id: 'glossary',
  paths: ['/glossary', '/glossary/:id'],
  nav: { order: 80, place: 'menu' },
  load(request) {
    const { site, params } = request;
    if (!params['id']) return { page: 'list', ...loadList(request) };
    const term = loadTerm(site, params['id']);
    return term instanceof NotFound ? term : { page: 'term', ...term };
  },
  head(props) {
    if (props.page === 'term')
      return {
        title: toTitle(
          props.term,
          ': meaning, sources and use',
          ': meaning and sources',
          ': meaning',
        ),
        description: toDescription(`${props.meaning} ${props.more}`),
      };
    const { q, category, total, terms } = props;
    const subject = category ? categories[category] : '';
    return {
      title: toTitle(
        [q && `“${shorten(q, 30)}”`, subject].filter(Boolean).join(' in ') ||
          'Glossary of Nigerian oil and gas',
        q || category ? ': glossary' : '',
      ),
      description:
        q || category
          ? `${terms.length} of ${total} terms of the glossary, in plain words, with the documents that support them.`
          : `${total} terms of the Nigerian oil and gas industry in plain words, each with the document that supports it, and a converter for units.`,
    };
  },
  component: (props) => (props.page === 'term' ? TermPage(props) : GlossaryPage(props)),
  addresses: (site) => ['/glossary', ...site.glossary.map(({ id }) => `/glossary/${id}`)],
  examples: () => [
    '/glossary?category=gas',
    '/glossary?q=production',
    '/glossary?q=condensete+volume&category=units',
    '/glossary?amount=250&unit=mmscf',
  ],
  search: (site) =>
    site.glossary.map(({ id, term, aliases, definition }) => ({
      kind,
      name: term,
      aliases,
      to: `glossary/${id}`,
      text: firstSentence(definition),
    })),
} satisfies PageModule<Props>;
