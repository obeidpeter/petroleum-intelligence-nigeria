import type { ComponentChildren } from 'preact';
import { formatList } from '../../../shared/format.ts';
import { AskForm } from '../../components/ask-form/ask-form.tsx';
import { DatedList } from '../../components/dated-list/dated-list.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { FreshnessStrip, type FreshnessItem } from '../../components/freshness/freshness.tsx';
import { Island } from '../../components/island/island.tsx';
import { KeyFigures } from '../../components/key-figures/key-figures.tsx';
import { LayerCounts, ShapeLegend } from '../../components/layer-shape/layer-shape.tsx';
import { LineLegend } from '../../components/line-key/line-key.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { MapPair } from '../../components/map/map.tsx';
import { StillNotes } from '../../components/map/notes.tsx';
import { Picture } from '../../components/map/picture.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { SourceLink } from '../../components/source/source.tsx';
import { StatusSummary, StatusWord } from '../../components/status/status.tsx';
import type { Entry } from './agenda.ts';
import type { Facilities } from './facilities.ts';
import type { GasParts } from './gas.ts';
import type { Finding, NewestFigures } from './newest.ts';
import type { OilTrend } from './oil.ts';

export interface HomeProps {
  /** YYYY-MM-DD, in Lagos. */
  today: string;
  finding: Finding;
  freshness: FreshnessItem[];
  figures: NewestFigures;
  oil: OilTrend;
  gas: GasParts | undefined;
  dates: Entry[];
  changes: Entry[];
  facilities: Facilities;
}

export const HomePage = (props: HomeProps) => (
  <>
    <Top {...props} />
    <Newest {...props} />
    <Oil {...props} />
    <Gas {...props} />
    <Agenda {...props} />
    <Map {...props} />
    {/* Paper leads nowhere. */}
    <div class="no-print">
      <Section id="next" title="Where to go from here">
        <NextSteps
          steps={[
            {
              to: 'catalogue',
              label: 'Look up one measure or table',
              note: 'Its method, its limits, every month on record and its files',
            },
            {
              to: 'states',
              label: 'See what is in one state',
              note: 'Its fields, plants, depots and pipelines, and who runs them',
            },
            {
              to: 'glossary',
              label: 'Look up a term',
              note: 'Units, abbreviations and the words of the law, in plain English',
            },
            {
              to: 'about',
              label: 'Read how this site is made',
              note: 'Where the figures come from and how they are checked',
            },
          ]}
        />
      </Section>
    </div>
  </>
);

/** The finding, what a reader has to know to use it, and three ways into the site. */
const Top = ({ finding }: HomeProps) => {
  const { title, figure, unit, changes, missing, status, meaning, source } = finding;
  return (
    <PageTop
      large
      title={title}
      lede={
        <>
          The exact figure is <b>{figure}</b> ({unit})
          {changes.length > 0 && `, ${formatList(changes)}`}. It is <StatusWord status={status} />:{' '}
          {meaning}
          {missing.map((text) => ` ${text}`)}
        </>
      }
      side={{
        label: 'Where to start',
        content: (
          <>
            <NextSteps
              steps={[
                {
                  to: 'explore',
                  label: 'Check, compare or cite a figure',
                  note: 'Oil, gas, rigs, fuel supply and prices, month by month',
                },
                {
                  to: 'business',
                  label: 'Start or run a petroleum business',
                  note: 'Permits, who grants them and what the law charges',
                },
                {
                  to: 'ask',
                  label: 'Ask a question',
                  note: 'In plain words. Every answer names its source',
                },
              ]}
            />
            <div class="home-ask">
              <AskForm id="home-question" />
            </div>
          </>
        ),
      }}
    >
      <p class="home-source note">
        Source: <SourceLink {...source} />.{' '}
        <SiteLink to="catalogue/combined">Method, limits and every month</SiteLink>
      </p>
    </PageTop>
  );
};

/** What each row counts, for a reader who meets the name for the first time. */
const notes: Readonly<Record<string, ComponentChildren>> = {
  combined: (
    <>
      crude oil plus <SiteLink to="glossary/condensate">condensate</SiteLink>
    </>
  ),
  crude: 'without condensate',
  gas: 'all gas produced, as a daily average',
  domestic: 'sold by producers to buyers in Nigeria',
  'rigs-active': (
    <>
      <SiteLink to="glossary/active-rig">at work</SiteLink> on land and offshore
    </>
  ),
  'petrol-supply': 'million litres a day, from imports and refineries in Nigeria',
  'petrol-stock-days': (
    <>
      how long <SiteLink to="glossary/stock-days">the stock</SiteLink> would last
    </>
  ),
  'price-crude': (
    <>
      a <SiteLink to="glossary/bonny-light">Nigerian crude oil</SiteLink>
    </>
  ),
};

/** How fresh each publication is, and the newest figure of each measure. */
function Newest({ freshness, figures }: HomeProps) {
  const { rows, from, to, units, gaps, flaredShare } = figures;
  const flared = (
    <>
      <SiteLink to="glossary/gas-flaring">burnt off</SiteLink>
      {flaredShare && `, ${flaredShare} of all gas`}
    </>
  );
  return (
    <section class="home-newest" aria-labelledby="newest-title">
      <h2 class="sr" id="newest-title">
        The newest national figures
      </h2>
      <FreshnessStrip items={freshness} />
      <KeyFigures
        caption="The newest national figures, each with its month, status, source and two changes"
        from={from}
        to={to}
        figures={rows.map(({ source, ...row }) => ({
          ...row,
          note: row.id === 'gas-flared' ? flared : notes[row.id],
          source: <SourceLink {...source} />,
        }))}
      />
      <div class="home-notes note">
        <div class="home-with-trends">
          <LineLegend />
        </div>
        <p class="quiet">
          <span class="home-with-trends">
            Every trend line shares one calendar and has its own scale, so compare shapes, not
            heights.
          </span>{' '}
          {units.join(' ')}
          {gaps.map(({ names, text }) => (
            <span key={text}>
              {' '}
              {names}: {text}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}

const Oil = ({ oil: { title, sentence, months, chart }, today }: HomeProps) => (
  <Section
    id="oil"
    title={title}
    intro={sentence}
    side={
      <Facts
        facts={[
          { term: 'Status', value: <StatusSummary months={months} /> },
          {
            term: 'Method',
            value: (
              <>
                Daily averages as the publisher states them. The gap between the two lines is
                condensate. <SiteLink to="guide/methods-oil">More on the oil figures</SiteLink>
              </>
            ),
          },
          {
            term: 'Limits',
            value:
              'National totals only. The publisher groups output by terminal and stream, not by state',
          },
        ]}
      />
    }
  >
    <p class="home-no-chart" data-without-script>
      The chart needs JavaScript. The table below has the same figures, month by month.
    </p>
    <Island of="chart/chart" when="visible" props={{ ...chart, openedOn: today }} />
  </Section>
);

const Gas = ({ gas, today }: HomeProps) =>
  gas && (
    <Section
      id="gas"
      title={gas.title}
      intro={gas.sentence}
      side={
        <Facts
          facts={[
            {
              term: 'Unit',
              value: `${gas.unit} The volume of the whole month stands below each daily average, as it is published`,
            },
            {
              term: 'What the names mean',
              value: (
                <>
                  <SiteLink to="glossary/field-use">Field use</SiteLink> is fuel, gas lift and gas
                  put back into the ground. <SiteLink to="glossary/shrinkage">Shrinkage</SiteLink>{' '}
                  is what was neither used nor flared
                </>
              ),
            },
            {
              term: 'Limits',
              value: (
                <>
                  Sales by producers, not what customers used.{' '}
                  <SiteLink to="guide/methods-gas">More on the gas figures</SiteLink>
                </>
              ),
            },
          ]}
        />
      }
    >
      <Island of="chart/bars" when="visible" props={{ ...gas.bars, openedOn: today }} />
    </Section>
  );

/** The next dates, and in the margin what is new on the site. */
const Agenda = ({ dates, changes, today }: HomeProps) => (
  <Section
    id="dates"
    title="Next dates"
    sideLabel="What changed"
    side={
      <>
        <h3 class="home-side-title">What changed</h3>
        <DatedList
          items={changes.map(({ title, ...change }) => ({
            ...change,
            title: (
              <SiteLink to="changes" place={change.id}>
                {title}
              </SiteLink>
            ),
          }))}
        />
        <p class="home-more">
          <SiteLink to="changes">All changes</SiteLink>
        </p>
      </>
    }
  >
    <DatedList
      today={today}
      items={dates.map(({ title, ...date }) => ({
        ...date,
        title: <SiteLink to={`calendar/${date.id}`}>{title}</SiteLink>,
      }))}
    />
    <p class="home-more">
      <SiteLink to="calendar">The full calendar</SiteLink>
    </p>
  </Section>
);

/** Two still pictures of the map, with one set of notes, because both would say nearly the same. */
function Map({ facilities }: HomeProps) {
  const { total, country, delta, unnamed, layers, forms } = facilities;
  return (
    <Section
      id="map"
      title={`${total} facilities on the map`}
      sideLabel="What the marks mean"
      side={
        <div class="home-legend">
          <LayerCounts
            layers={layers.map(({ label, ...layer }) => ({
              ...layer,
              name: <SiteLink to={`map/${layer.id}`}>{label}</SiteLink>,
            }))}
          />
          <ShapeLegend counts={forms} />
          <p class="quiet">A place without a mark may still have facilities.</p>
        </div>
      }
    >
      <MapPair>
        {[
          { id: 'map-country', name: 'The country', still: country },
          { id: 'map-delta', name: 'The Niger Delta, framed on the first map', still: delta },
        ].map(({ id, name, still }) => (
          <figure key={id}>
            <figcaption class="home-map-name">{name}</figcaption>
            <div class="map-view">
              <Picture id={id} still={still} />
            </div>
          </figure>
        ))}
      </MapPair>
      <StillNotes still={{ ...country, small: { ...country.small, missing: unnamed } }} />
      <p class="home-more">
        <SiteLink to="map">Open the map</SiteLink>
      </p>
    </Section>
  );
}
