import { linkAddress } from '../../../shared/links.ts';
import { LinkButton } from '../../components/button/button.tsx';
import { SelectField, TextField } from '../../components/field/field.tsx';
import { FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { Island } from '../../components/island/island.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { Empty } from '../../components/message/message.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { quote, type QueryNotice } from '../../lib/query.ts';
import type { ConverterProps } from './converter.island.tsx';
import { categories, filters } from './parameters.ts';

interface ListedTerm {
  id: string;
  term: string;
  /** The first sentence of the definition. */
  meaning: string;
}

export interface GlossaryProps {
  q: string;
  category: '' | keyof typeof categories;
  notices: readonly QueryNotice[];
  /** The words that were looked for, when a spelling mistake was corrected. */
  readAs: string | undefined;
  /** By name, or the best first when there are words to look for. */
  terms: ListedTerm[];
  total: number;
  /** How many more terms match in other subjects. */
  elsewhere: number;
  /** The unit of the converter that the words name, when they name one. */
  inConverter: string | undefined;
  converter: ConverterProps;
}

const toConverter = { to: 'converter', label: 'Go to the converter' };

const countOf = (count: number) => `${count} ${count === 1 ? 'term' : 'terms'}`;

export function GlossaryPage(props: GlossaryProps) {
  const { q, category, notices, terms, total, converter } = props;
  const filtered = q !== '' || category !== '';
  return (
    <>
      <PageTop
        title="Glossary"
        lede={`${total} terms in plain words, each with the document that supports it.`}
      >
        <p class="glossary-to-converter">
          <JumpLink to="converter">Convert units</JumpLink>
        </p>
        <AddressNotice notices={notices} jumps={{ amount: toConverter, unit: toConverter }} />
      </PageTop>
      <Section
        id="list"
        title="Terms"
        hideTitle
        sideLabel="Convert units"
        side={
          <div id="converter">
            <h2 class="glossary-converter-title">Convert units</h2>
            <Island of="glossary/converter" when="visible" props={converter} />
          </div>
        }
      >
        <LiveForm
          results="terms"
          action={linkAddress('glossary')}
          label="Filter the glossary"
          count={filtered ? `${terms.length} of ${countOf(total)}` : countOf(total)}
          chosen={[q && quote(q), category && categories[category]]}
          keep={{ amount: converter.amount, unit: converter.unit }}
        >
          <FilterItem size="wide">
            <TextField
              id="glossary-words"
              name="q"
              type="search"
              label="Term or abbreviation"
              value={q}
              longest={filters.q.longest}
            />
          </FilterItem>
          <FilterItem size="fit">
            <SelectField
              id="glossary-category"
              name="category"
              label="Subject"
              value={category}
              options={[
                { value: '', label: 'All subjects' },
                ...Object.entries(categories).map(([value, label]) => ({ value, label })),
              ]}
            />
          </FilterItem>
        </LiveForm>
        <div id="terms">
          <Terms {...props} />
        </div>
      </Section>
    </>
  );
}

/** From here on the list is so long that the letters above it save the reader time. */
const manyTerms = 40;

/** What the filters change. */
function Terms({ q, category, terms, readAs, elsewhere, inConverter }: GlossaryProps) {
  if (!terms.length) return <NothingFound {...{ q, category, elsewhere, inConverter }} />;
  // The best matches stand first, so the letters would not be in order.
  if (q)
    return (
      <>
        {readAs && (
          <p class="glossary-hint">
            No term has “{q}”. These are for “{readAs}”.
          </p>
        )}
        {inConverter && <InConverter unit={inConverter} />}
        <List terms={terms} />
      </>
    );

  const groups = new Map<string, ListedTerm[]>();
  for (const term of terms) {
    const letter = term.term.charAt(0).toUpperCase();
    groups.set(letter, [...(groups.get(letter) ?? []), term]);
  }
  return (
    <>
      {terms.length >= manyTerms && (
        <nav aria-label="Letters">
          <ul class="glossary-letters" role="list">
            {[...groups.keys()].map((letter) => (
              <li key={letter}>
                <JumpLink to={`letter-${letter.toLowerCase()}`}>{letter}</JumpLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {[...groups].map(([letter, items]) => (
        <section
          key={letter}
          id={`letter-${letter.toLowerCase()}`}
          aria-labelledby={`letter-${letter.toLowerCase()}-title`}
        >
          <h3 class="glossary-letter" id={`letter-${letter.toLowerCase()}-title`}>
            {letter}
          </h3>
          <List terms={items} />
        </section>
      ))}
    </>
  );
}

const InConverter = ({ unit }: { unit: string }) => (
  <p class="glossary-hint">
    The converter on this page has {unit}. <JumpLink to="converter">Convert units</JumpLink>
  </p>
);

const List = ({ terms }: { terms: readonly ListedTerm[] }) => (
  <dl class="glossary-terms">
    {terms.map(({ id, term, meaning }) => (
      <div key={id}>
        <dt>
          <SiteLink to={`glossary/${id}`}>{term}</SiteLink>
        </dt>
        <dd>{meaning}</dd>
      </div>
    ))}
  </dl>
);

const NothingFound = ({
  q,
  category,
  elsewhere,
  inConverter,
}: Pick<GlossaryProps, 'q' | 'category' | 'elsewhere' | 'inConverter'>) => (
  <Empty
    title={
      category ? `No term about “${categories[category]}” matches “${q}”` : `No term matches “${q}”`
    }
    action={
      elsewhere ? (
        <LinkButton to="glossary" query={{ q }}>
          Look in all subjects
        </LinkButton>
      ) : (
        <LinkButton to="search" query={{ q }}>
          Search the whole site
        </LinkButton>
      )
    }
  >
    {inConverter && <InConverter unit={inConverter} />}
    {elsewhere ? (
      <p>
        {countOf(elsewhere)} in other subjects {elsewhere === 1 ? 'does' : 'do'}.
      </p>
    ) : (
      <p>
        Try another word or an abbreviation. A figure, a place or a permit has a page of its own.
      </p>
    )}
  </Empty>
);
