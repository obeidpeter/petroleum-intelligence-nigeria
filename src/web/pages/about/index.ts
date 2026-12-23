import { formatDate } from '../../../shared/format.ts';
import { citedSource } from '../../lib/cites.ts';
import { linkLabel } from '../../lib/link-label.ts';
import type { PageModule } from '../../lib/page.ts';
import type { Site } from '../../lib/site.ts';
import { AboutPage, type AboutProps } from './about.tsx';

const sections = (site: Site) => site.guide.filter(({ guide }) => guide === 'about');

export default {
  id: 'about',
  paths: ['/about'],
  load: ({ site, today }) => ({
    citation: `Petroleum Intelligence Nigeria, About this site, opened on ${formatDate(today)}.`,
    // The section with the oldest review decides how old the page is.
    reviewedOn: sections(site)
      .map(({ reviewedOn }) => reviewedOn)
      .sort()[0],
    checkedOn: site.site.checkedOn,
    contact: site.site.contact,
    methods: site.guide
      .filter(({ guide }) => guide === 'methods')
      .map(({ id, title }) => ({ to: `guide/${id}`, label: title })),
    sections: sections(site).map(({ id, title, summary, paragraphs, related = [] }) => ({
      id,
      title,
      summary,
      paragraphs: paragraphs.map(({ text, cites }) => ({
        text,
        sources: cites.map((cite) => citedSource(site, cite)),
      })),
      related: related.map((to) => ({ to, label: linkLabel(site, to) })),
    })),
  }),
  head: () => ({
    title: 'About this site: purpose, method and limits',
    description:
      'Who Petroleum Intelligence Nigeria is for, what it covers, how figures are checked, how mistakes are corrected and how to cite the site.',
  }),
  component: AboutPage,
  addresses: () => ['/about'],
  search: (site) =>
    sections(site).map(({ id, title, summary }) => ({
      kind: 'About this site',
      name: title,
      aliases: [],
      to: `guide/${id}`,
      text: summary,
    })),
} satisfies PageModule<AboutProps>;
