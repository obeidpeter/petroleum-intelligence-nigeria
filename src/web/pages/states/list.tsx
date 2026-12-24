import { linkAddress } from '../../../shared/links.ts';
import { LinkButton } from '../../components/button/button.tsx';
import { SelectField, TextField } from '../../components/field/field.tsx';
import { FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { Empty } from '../../components/message/message.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { Table } from '../../components/table/table.tsx';
import { quote, type QueryNotice } from '../../lib/query.ts';
import { filters, zones } from './parameters.ts';

export interface ListedState {
  id: string;
  title: string;
  capital: string;
  /** "26 facilities, 16 of them operating". Left out for a state without records. */
  counts?: string;
  /** "Oil and gas fields, terminals". */
  kinds?: string;
}

export interface ListProps {
  q: string;
  zone: '' | keyof typeof zones;
  notices: readonly QueryNotice[];
  /** The words that were looked for, when a spelling mistake was corrected. */
  readAs?: string;
  groups: readonly { zone: keyof typeof zones; states: readonly ListedState[] }[];
  found: number;
  total: number;
  /** How many more states match in other zones. */
  elsewhere: number;
  /** Counts of the whole country. */
  withRecords: number;
  onLand: number;
  atSea: number;
  shared: number;
}

export const StatesPage = (props: ListProps) => {
  const { q, zone, notices, found, total, withRecords, onLand, atSea, shared } = props;
  const isWhole = !q && !zone;
  return (
    <>
      <PageTop
        title="States"
        lede={`What is on record in each state and in the Federal Capital Territory. ${withRecords} of the ${total} have at least one facility.`}
      >
        <AddressNotice notices={notices} />
      </PageTop>
      <Section
        id="list"
        title="The states by zone"
        hideTitle
        sideLabel="How the facilities are counted"
        side={
          <div class="flow">
            <p>
              The {onLand} facilities on land are counted where they lie. {shared} of them lie in
              several states, such as a long pipeline, and count in each.
            </p>
            <p>{atSea} more stand at sea, and lie in no state.</p>
            <p class="states-alone">
              <SiteLink to="assets" query={{ q: 'offshore' }}>
                Look for “offshore” in the list of facilities
              </SiteLink>
            </p>
            <p>
              A state without a record can still have facilities. This site has only what a
              published source supports with a name and a place.
            </p>
            <p class="states-alone">
              <SiteLink to="guide/methods-map">What a record needs</SiteLink>
            </p>
          </div>
        }
      >
        <LiveForm
          results="states"
          action={linkAddress('states')}
          label="Filter the states"
          count={
            isWhole
              ? `${total - 1} states and the Federal Capital Territory`
              : `${found} of ${total} states`
          }
          chosen={[q && quote(q), zone && zones[zone]]}
        >
          <FilterItem size="wide">
            <TextField
              id="states-words"
              name="q"
              type="search"
              label="State or its capital"
              value={q}
              longest={filters.q.longest}
            />
          </FilterItem>
          <FilterItem size="fit">
            <SelectField
              id="states-zone"
              name="zone"
              label="Zone"
              value={zone}
              options={[
                { value: '', label: 'All zones' },
                ...Object.entries(zones).map(([value, label]) => ({ value, label })),
              ]}
            />
          </FilterItem>
        </LiveForm>
        <div id="states" class="states-list">
          <Results {...props} />
        </div>
      </Section>
      <Section id="next" title="Where to go from here">
        <NextSteps
          steps={[
            {
              to: 'map',
              label: 'See all facilities on one map',
              note: 'With filters for the kind, the state and the operator',
            },
            {
              to: 'guide/methods-left-out',
              label: 'Read why there is no output by state',
              note: 'What is published, what may not be repeated, and where it is',
            },
            {
              to: 'business',
              label: 'Find the permits for a business',
              note: 'What to apply for, in order, with the federal fees',
            },
          ]}
        />
      </Section>
    </>
  );
};

/** What the filters change. */
function Results({ q, zone, groups, found, readAs, elsewhere }: ListProps) {
  if (!found)
    return (
      <Empty
        title={zone ? `No state in the ${zones[zone]} matches “${q}”` : `No state matches “${q}”`}
        action={
          elsewhere ? (
            <LinkButton to="states" query={{ q }}>
              Look in all zones
            </LinkButton>
          ) : (
            <LinkButton to="search" query={{ q }}>
              Search the whole site
            </LinkButton>
          )
        }
      >
        {elsewhere ? (
          <p>
            {elsewhere === 1 ? 'One state' : `${elsewhere} states`} in other zones{' '}
            {elsewhere === 1 ? 'does' : 'do'}.
          </p>
        ) : (
          <p>
            This list has the states and their capitals. The search of the whole site knows other
            towns, facilities and companies.
          </p>
        )}
      </Empty>
    );
  return (
    <>
      {readAs && (
        <p class="states-hint">
          No state has “{q}”. This is for “{readAs}”.
        </p>
      )}
      <Table
        caption="The states with the facilities on record"
        phones="brief"
        groups={groups.map(({ zone: id, states }) => ({
          id: `zone-${id}`,
          title: zones[id],
          rows: states,
        }))}
        rowId={({ id }) => id}
        columns={[
          {
            head: 'State',
            cell: ({ id, title }) => <SiteLink to={`states/${id}`}>{title}</SiteLink>,
            below: ({ capital }) => `Capital: ${capital}`,
          },
          {
            head: 'On record',
            cell: ({ counts }) => counts ?? <span class="quiet">No facility on record</span>,
            below: ({ kinds }) => kinds,
          },
        ]}
      />
    </>
  );
}
