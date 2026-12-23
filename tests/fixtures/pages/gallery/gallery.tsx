import { PageTop } from '../../../../src/web/components/page-top/page-top.tsx';
import { Section } from '../../../../src/web/components/section/section.tsx';
import type { GalleryEntry } from '../../../../src/web/gallery/entry.ts';
import type { Site } from '../../../../src/web/lib/site.ts';
import { look } from './look.tsx';

export interface GalleryProps {
  site: Site;
  entries: readonly ({ id: string } & GalleryEntry)[];
}

/** Every component in every state, one below the other. */
export const GalleryPage = ({ site, entries }: GalleryProps) => (
  <>
    <PageTop
      title="Components and their states"
      lede="A sheet for the people who build the site. The figures are examples: cite the pages of the site and never this one."
    />
    {[{ id: 'look', ...look }, ...entries].map(({ id, title, about, wide, examples }) => (
      <Section
        id={id}
        title={title}
        {...(wide ? { intro: about } : { side: <p>{about}</p> })}
        key={id}
      >
        {examples.map(({ name, content }) => (
          <div class="gallery-example" key={name}>
            <p class="gallery-name">{name}</p>
            {typeof content === 'function' ? content(site) : content}
          </div>
        ))}
      </Section>
    ))}
  </>
);
