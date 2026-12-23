import { Facts } from '../../components/facts/facts.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { LinkList } from '../../components/link-list/link-list.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { SourceList, type ListedSource } from '../../components/source/source.tsx';
import { places, type usesOf } from './uses.ts';

export interface TermProps {
  term: string;
  /** The first sentence of the definition, and the rest of it. */
  meaning: string;
  more: string;
  example: string | undefined;
  category: { id: string; label: string };
  related: { to: string; label: string }[];
  sources: ListedSource[];
  uses: ReturnType<typeof usesOf>;
}

export const TermPage = ({
  term,
  meaning,
  more,
  example,
  category,
  related,
  sources,
  uses,
}: TermProps) => (
  <>
    <PageTop
      place={{ above: [{ label: 'Glossary', to: 'glossary' }], here: term }}
      title={term}
      lede={meaning}
      side={{
        label: 'About this term',
        content: (
          <Facts
            facts={[
              {
                term: 'Subject',
                value: (
                  <SiteLink to="glossary" query={{ category: category.id }}>
                    {category.label}
                  </SiteLink>
                ),
                wide: category.id !== 'units',
              },
              ...(category.id === 'units'
                ? [
                    {
                      term: 'Converter',
                      value: (
                        <SiteLink to="glossary" place="converter">
                          Convert units
                        </SiteLink>
                      ),
                    },
                  ]
                : []),
              ...(related.length
                ? [{ term: 'Related terms', value: <LinkList links={related} />, wide: true }]
                : []),
            ]}
          />
        ),
      }}
    >
      {more && <p class="prose">{more}</p>}
      {example && (
        <p class="prose">
          <span class="quiet">Example.</span> {example}
        </p>
      )}
    </PageTop>
    <Section id="sources" title="Sources">
      <SourceList sources={sources} />
    </Section>
    {uses.length > 0 && <Uses uses={uses} />}
  </>
);

/** How many pages of one kind are shown at once. */
const most = 6;

const Uses = ({ uses }: Pick<TermProps, 'uses'>) => (
  <Section
    id="uses"
    title="Where this site uses the term"
    side={
      <p>
        Pages whose text has the term or its abbreviation, or that link to it. A longer term that
        contains this one does not count.
      </p>
    }
  >
    <div class="glossary-uses">
      {uses.map(({ place, uses: pages }) => (
        <div key={place}>
          <h3>{places[place]}</h3>
          {place === 'calendar' ? (
            // The dates stand together on one page.
            <p>
              <SiteLink to="calendar">
                {pages.length} {pages.length === 1 ? 'date' : 'dates'}
              </SiteLink>
              :{' '}
              {pages
                .slice(0, 3)
                .map(({ label }) => label)
                .join('; ')}
              {pages.length > 3 && '; and others'}
            </p>
          ) : (
            <>
              <LinkList links={pages.slice(0, most)} />
              {pages.length > most && (
                <Fold summary={`${pages.length - most} more`}>
                  <LinkList links={pages.slice(most)} />
                </Fold>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  </Section>
);
