// A sheet with every component in every state, for the people who build the site. It is not a page
// of the site. `npm run gallery` writes it, and the browser tests open it.
import type { ComponentChildren } from 'preact';
import { PageTop } from '../components/page-top/page-top.tsx';
import { Section } from '../components/section/section.tsx';
import { JumpLink } from '../components/stand-in/links.tsx';
import { Footer } from '../shell/footer.tsx';
import { Header, type HeaderItem } from '../shell/header.tsx';

/** What a file named <component>.gallery.tsx has as its default export. */
export interface GalleryEntry {
  title: string;
  /** When to use it, and what to look at. */
  about: ComponentChildren;
  /** For a component that takes the whole width of a page. */
  wide?: boolean;
  examples: readonly { name: string; content: ComponentChildren }[];
}

const navigation: HeaderItem[] = [
  { label: 'Explore', to: 'explore', place: 'bar' },
  { label: 'Map', to: 'map', place: 'bar', current: 'page' },
  { label: 'Business', to: 'business', place: 'bar' },
  { label: 'Ask', to: 'ask', place: 'bar' },
  { label: 'Licensing', to: 'licensing', place: 'menu' },
  { label: 'Calendar', to: 'calendar', place: 'menu' },
  { label: 'Guide', to: 'guide', place: 'menu' },
  { label: 'Glossary', to: 'glossary', place: 'menu' },
  { label: 'Sources', to: 'sources', place: 'menu' },
];
const links = [
  { label: 'About and method', to: 'about' },
  { label: 'Data and sources', to: 'sources' },
  { label: 'What changed', to: 'changes' },
];

/** The body of the sheet. scripts/lib/gallery.ts puts the document, styles and scripts round it. */
export const Gallery = ({ entries }: { entries: Readonly<Record<string, GalleryEntry>> }) => (
  <>
    <JumpLink class="skip" to="main">
      Skip to the page
    </JumpLink>
    <Header navigation={navigation} />
    <main id="main" class="page" tabindex={-1}>
      <p class="print-only note">Petroleum Intelligence Nigeria. A sheet for building the site.</p>
      <PageTop
        title="Components and their states"
        lede="A sheet for the people who build the site. The figures are examples: cite the pages of the site and never this one."
      />
      {Object.entries(entries).map(([id, { title, about, wide, examples }]) => (
        <Section
          id={id}
          title={title}
          {...(wide ? { intro: about } : { side: <p>{about}</p> })}
          key={id}
        >
          {examples.map(({ name, content }) => (
            <div class="gallery-example" key={name}>
              <h3 class="gallery-name">{name}</h3>
              {content}
            </div>
          ))}
        </Section>
      ))}
    </main>
    <Footer checkedOn="2026-12-23" links={links} />
  </>
);
