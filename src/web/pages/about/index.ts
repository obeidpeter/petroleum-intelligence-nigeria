import { formatDate } from '../../../shared/format.ts';
import { linkLabel } from '../../lib/link-label.ts';
import type { PageModule } from '../../lib/page.ts';
import type { Site } from '../../lib/site.ts';
import { AboutPage, type AboutProps } from './about.tsx';

const sections = (site: Site) => site.guide.filter(({ guide }) => guide === 'about');

export default {
  id: 'about',
  paths: ['/about'],
  nav: { label: 'About', order: 90, place: 'menu' },
  load: ({ site, today }) => ({
    citation: `Petroleum Intelligence Nigeria, About this reference, opened on ${formatDate(today)}.`,
    // The section with the oldest review decides how old the page is.
    reviewedOn: sections(site)
      .map(({ reviewedOn }) => reviewedOn)
      .sort()[0],
    contact: site.site.contact,
    sections: sections(site).map(({ id, title, summary, paragraphs, related = [] }) => ({
      id,
      title,
      summary,
      paragraphs: paragraphs.map(({ text, cites }) => ({
        text,
        cites: cites.map(({ source, locator }) => {
          const { title, url } = site.get('sources', source);
          return { title, url, locator };
        }),
      })),
      related: related.map((to) => ({ to, label: linkLabel(site, to) })),
    })),
  }),
  head: () => ({
    title: 'About this site: purpose, method and limits',
    description:
      'Who Petroleum Intelligence Nigeria is for, what it covers, how figures are checked, how to cite them and how to report an error.',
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
