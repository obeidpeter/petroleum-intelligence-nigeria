import { isQuestion } from '../../../shared/asking.ts';
import { formatNumber } from '../../../shared/format.ts';
import { AskThis } from '../../components/ask-form/ask-form.tsx';
import { ButtonRow, LinkButton } from '../../components/button/button.tsx';
import { LinkList, NextSteps } from '../../components/link-list/link-list.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { SearchForm } from '../../components/search-form/search-form.tsx';
import {
  NamedThing,
  NotCovered,
  ResultGroup,
  ResultList,
  type NamedThingProps,
  type NotCoveredProps,
  type ResultGroupProps,
  type ResultProps,
} from '../../components/search-results/search-results.tsx';
import { Section } from '../../components/section/section.tsx';
import type { Query } from '../../../shared/links.ts';
import type { QueryNotice } from '../../lib/query.ts';
import { examples } from './examples.ts';

export interface SearchProps {
  q: string;
  notices: readonly QueryNotice[];
  /** Left out before there are words. */
  found?: Found;
}

/** The facilities of one kind with one status, for words such as "working refineries". */
interface StatusListProps {
  title: string;
  /** How many there are, and how many others with which status. */
  says: string;
  results: readonly ResultProps[];
  total: number;
  /** What the map and its list show for the same words. */
  query: Query;
}

interface Found {
  byStatus?: StatusListProps;
  /** The words after a spelling mistake was corrected. */
  readAs?: string;
  /** What the word was taken for, when that is not plain. */
  meaning?: string | undefined;
  /** True when no page has all the words. */
  partly: boolean;
  /** The kind of result that the page is limited to: "Terms". */
  kind?: string;
  /** What the words name. */
  things: readonly Omit<NamedThingProps, 'id'>[];
  /** What the words name and the site does not have. */
  subjects: readonly Omit<NotCoveredProps, 'id'>[];
  groups: readonly ResultGroupProps[];
  /** How many results are in the groups together. */
  total: number;
  /** Subjects that only have the words somewhere. */
  otherSubjects: readonly Omit<NotCoveredProps, 'id'>[];
  similar: readonly string[];
}

export const SearchPage = ({ q, notices, found }: SearchProps) => (
  <>
    <PageTop title="Search">
      <SearchForm id="search-words" value={q} />
      <AddressNotice notices={notices} />
      {isQuestion(q) && (
        <AskThis question={q} label="Ask it">
          This reads like a question. You can ask it instead, and get one answer with its source.
        </AskThis>
      )}
      {found?.readAs && (
        <p>
          Nothing here is spelt “{q}”. These are the results for <b>“{found.readAs}”</b>.
        </p>
      )}
      {found?.meaning && <p>{found.meaning}</p>}
    </PageTop>
    {found ? <Findings q={q} {...found} /> : <Start />}
  </>
);

const Findings = ({ q, ...found }: { q: string } & Found) => (
  <>
    {found.byStatus && <StatusList {...found.byStatus} />}
    {found.things.map((thing, index) => (
      <NamedThing {...thing} id={`named-${index + 1}`} key={thing.name} />
    ))}
    <NotCoveredList id="subject" subjects={found.subjects} />
    <Results q={q} {...found} />
    <NotCoveredList id="other-subject" subjects={found.otherSubjects} />
  </>
);

const NotCoveredList = ({ id, subjects }: { id: string } & Pick<Found, 'subjects'>) => (
  <>
    {subjects.map((subject, index) => (
      <NotCovered {...subject} id={`${id}-${index + 1}`} key={subject.subject} />
    ))}
  </>
);

const StatusList = ({ title, says, results, total, query }: StatusListProps) => (
  <Section id="by-status" title={title} intro={says}>
    <div class="flow">
      {results.length > 0 && <ResultList results={results} />}
      <ButtonRow>
        <LinkButton to="assets" query={query}>
          {total > results.length ? `All ${total} as a list` : 'As a list'}
        </LinkButton>
        <LinkButton to="map" query={query}>
          On the map
        </LinkButton>
      </ButtonRow>
    </div>
  </Section>
);

/** Everything that has the words and is not named by them. */
function Results({ q, ...found }: { q: string } & Found) {
  const { partly, kind, groups, total, similar } = found;
  const isFirst = !found.things.length && !found.subjects.length && !found.byStatus;
  const title = !isFirst ? 'Other matches' : total ? 'Results' : `Nothing found for “${q}”`;
  return (
    <Section
      id="results"
      title={title}
      intro={
        <>
          {describeCount(total, found.readAs ?? q, isFirst)}
          {total > 0 && partly && ' No page has all of these words. These have some of them.'}
          {kind && (
            <>
              {` Only the ones under “${kind}” are shown. `}
              <SiteLink to="search" query={{ q }}>
                Show every kind
              </SiteLink>
            </>
          )}
        </>
      }
      side={
        // The offer above the results is enough for a question.
        !isQuestion(q) && (
          <AskThis question={q} label="Ask it as a question" inText>
            Not what you meant?
          </AskThis>
        )
      }
      sideLabel="Another way to find it"
    >
      {groups.map((group) => (
        <ResultGroup {...group} key={group.title} />
      ))}
      {isFirst && total === 0 && <Suggestions similar={similar} />}
    </Section>
  );
}

function describeCount(total: number, q: string, isFirst: boolean): string {
  if (total) return `${formatNumber(total, 0)} ${total === 1 ? 'result' : 'results'} for “${q}”.`;
  return isFirst
    ? 'Names work best: a place, a company, a permit or a figure, in one or two words.'
    : `No other page has “${q}”.`;
}

/** For a reader who found nothing. */
const Suggestions = ({ similar }: Pick<Found, 'similar'>) => (
  <div class="flow-l">
    {similar.length > 0 && (
      <div>
        <h3>Did you mean</h3>
        <LinkList
          links={similar.map((name) => ({ to: 'search', query: { q: name }, label: name }))}
        />
      </div>
    )}
    <NextSteps
      steps={[
        { to: 'guide/about-coverage', label: 'What this site covers and what it does not' },
        { to: 'glossary', label: 'Glossary', note: 'Words and abbreviations of the industry' },
        { to: 'assets', label: 'List of facilities', note: 'By layer, state, operator and status' },
      ]}
    />
  </div>
);

/** The page before there are words. */
const Start = () => (
  <Section
    id="examples"
    title="What you can find"
    intro="Figures, places, states, permits, fees, dates and terms, by any name that people use for them. A small spelling mistake does no harm."
    side={
      <p>
        Some subjects are not on this site.{' '}
        <SiteLink to="guide/about-coverage">What it covers and what it does not</SiteLink>
      </p>
    }
    sideLabel="What this site covers"
  >
    <LinkList
      links={examples.map(({ words, gives }) => ({
        to: 'search',
        query: { q: words },
        label: words,
        note: gives,
      }))}
    />
  </Section>
);
