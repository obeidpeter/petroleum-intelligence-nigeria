import { formatNumber, formatQuantity } from '../../../shared/format.ts';
import type { Query } from '../../../shared/links.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import { ButtonRow, LinkButton } from '../button/button.tsx';
import { Facts } from '../facts/facts.tsx';
import { LayerShape, type MarkProps } from '../layer-shape/layer-shape.tsx';
import { SiteLink } from '../link/site-link.tsx';
import { Section } from '../section/section.tsx';
import { Sources, type CitedSource } from '../source/source.tsx';
import { StatusWord } from '../status/status.tsx';

/** The newest figure of a measure, for a line of text. */
export interface NewestFigure {
  value: number;
  unit: string;
  digits: number;
  /** YYYY-MM. */
  period: string;
  status: MonthStatus;
}

interface Target {
  /** A site link, or an https address. */
  to: string;
  query?: Query;
}

interface Look {
  /** True where the figure is the answer. */
  strong?: boolean;
}

const FigureLine = ({ value, unit, digits, period, status, strong }: NewestFigure & Look) => {
  const amount = formatQuantity(value, unit, digits);
  return (
    <>
      {strong ? <b>{amount}</b> : amount} in {formatPeriod(period)}, <StatusWord status={status} />
    </>
  );
};

// ---------- The thing that the words name ----------

export interface NamedThingProps {
  /** Different for every section of the page. */
  id: string;
  name: string;
  /** What it is: the definition, the place, the licences, the next date. */
  text: string;
  figure?: NewestFigure;
  /** Its mark on the map, with what it is and where. */
  place?: { mark: MarkProps; text: string };
  /** Its pages, each with what the reader finds there. */
  pages: readonly (Target & { label: string })[];
  /** What each group of sources supports: "Definition", "Figure". */
  sources: readonly { term: string; sources: readonly CitedSource[] }[];
}

/** The first result when the words are the name of something: what it is, without a click. */
export const NamedThing = ({ id, name, text, figure, place, pages, sources }: NamedThingProps) => (
  <Section
    id={id}
    title={<span class="search-results-name">{name}</span>}
    {...(sources.length > 0
      ? {
          sideLabel: `${name}: sources`,
          side: (
            <Facts
              facts={sources.map(({ term, sources: own }) => ({
                term,
                value: <Sources sources={own} />,
              }))}
            />
          ),
        }
      : {})}
  >
    <div class="flow">
      {place && (
        <p>
          <LayerShape {...place.mark}>{place.text}</LayerShape>
        </p>
      )}
      <p class="lede">{text}</p>
      {figure && (
        <p>
          <FigureLine {...figure} strong />
        </p>
      )}
      <PageButtons pages={pages} />
    </div>
  </Section>
);

const PageButtons = ({ pages }: Pick<NamedThingProps, 'pages'>) => (
  <ButtonRow>
    {pages.map(({ to, query, label }) =>
      to.startsWith('https:') ? (
        <LinkButton href={to} key={to}>
          {label}
        </LinkButton>
      ) : (
        <LinkButton to={to} {...(query ? { query } : {})} key={to}>
          {label}
        </LinkButton>
      ),
    )}
  </ButtonRow>
);

export interface NotCoveredProps extends Pick<NamedThingProps, 'id' | 'pages'> {
  /** The subject: "Oil theft and crude losses". */
  subject: string;
  /** Why it is not here. */
  reason: string;
}

/** A subject that readers look for and that the site does not have, with the closest there is. */
export const NotCovered = ({ id, subject, reason, pages }: NotCoveredProps) => (
  <Section id={id} title={`Not on this site: ${subject}`} intro={reason}>
    <h3 class="search-results-nearest">The closest there is</h3>
    <PageButtons pages={pages} />
  </Section>
);

// ---------- The other results ----------

export interface ResultProps extends Target {
  name: string;
  /** What it says, in pieces. The words that were looked for are marked. */
  text?: readonly { text: string; wanted: boolean }[];
  figure?: NewestFigure & { months: string };
  /** What it is, in small letters. With a mark for something on the map. */
  about?: string;
  mark?: MarkProps;
}

const Result = ({ name, to, query, text, figure, about, mark }: ResultProps) => (
  <li>
    <p class="search-results-link">
      <SiteLink to={to} {...(query ? { query } : {})}>
        {name}
      </SiteLink>
    </p>
    {figure && (
      <p class="note">
        <FigureLine {...figure} />. {figure.months}
      </p>
    )}
    {about && <p class="note">{mark ? <LayerShape {...mark}>{about}</LayerShape> : about}</p>}
    {text && (
      <p>
        {text.map(({ text: piece, wanted }, index) =>
          wanted ? <b key={index}>{piece}</b> : piece,
        )}
      </p>
    )}
  </li>
);

export const ResultList = ({ results }: { results: readonly ResultProps[] }) => (
  <ul class="search-results" role="list">
    {results.map((result, index) => (
      <Result {...result} key={index} />
    ))}
  </ul>
);

export interface ResultGroupProps {
  /** What the results are: "Terms". */
  title: string;
  results: readonly ResultProps[];
  /** How many there are. The group shows the first of them. */
  total: number;
  /** Where all of them are. Left out on that page itself. */
  all?: Target;
}

/** The results of one kind. */
export function ResultGroup({ title, results, total, all }: ResultGroupProps) {
  const count = formatNumber(total, 0);
  const isPart = results.length < total;
  return (
    <div class="search-results-group">
      <h3>
        {title}, {isPart && `${results.length} of `}
        {count}
      </h3>
      <ResultList results={results} />
      {isPart && all && (
        <LinkButton
          to={all.to}
          {...(all.query ? { query: all.query } : {})}
          aria-label={`Show all ${count}: ${title.toLowerCase()}`}
        >
          Show all {count}
        </LinkButton>
      )}
      {isPart && !all && (
        <p class="search-results-more">
          These are the first {results.length}. One more word in the search makes the list shorter.
        </p>
      )}
    </div>
  );
}
