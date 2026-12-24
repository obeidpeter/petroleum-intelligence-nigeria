import { formatDate, formatList } from '../../../shared/format.ts';
import { Facts } from '../../components/facts/facts.tsx';
import { LinkList, NextSteps } from '../../components/link-list/link-list.tsx';
import { SiteLink } from '../../components/link/site-link.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { Table } from '../../components/table/table.tsx';
import type { Authority } from '../../lib/authorities.ts';
import type { TaskGroup } from './tasks.ts';

export interface HubProps {
  groups: TaskGroup[];
  businesses: {
    id: string;
    name: string;
    licences: string[];
    authorities: string[];
    stopIf: string | undefined;
  }[];
  regulators: { midstream: Authority; upstream: Authority };
  /** Who sets the fees: "CAC", "NMDPRA". */
  feesFrom: string[];
  checkedOn: string;
}

export const HubPage = ({ groups, businesses, regulators, feesFrom, checkedOn }: HubProps) => (
  <>
    <PageTop
      title="Start or run a petroleum business"
      lede="Choose what you want to do. The page of each business says which licence it takes, who grants it, what the law charges, in which order the steps come, and when to stop."
      side={{
        label: 'About these pages',
        content: (
          <div class="business-about">
            <p>General information, not legal advice.</p>
            <p>
              The regulator decides which licence fits a plan.{' '}
              <SiteLink to="guide/about-no-advice">What that means</SiteLink>
            </p>
          </div>
        ),
      }}
    />
    <Section
      id="tasks"
      title="What do you want to do?"
      sideLabel="The two regulators"
      side={
        <div class="business-about">
          <p>
            <b>
              <Name {...regulators.midstream} />
            </b>{' '}
            regulates midstream and downstream work: processing, transport, storage and sale.
          </p>
          <p>
            <b>
              <Name {...regulators.upstream} />
            </b>{' '}
            regulates upstream work: exploration and production.
          </p>
        </div>
      }
    >
      <div class="cols">
        {groups.map(({ title, note, tasks }) => (
          <div key={title}>
            <h3>{title}</h3>
            <p class="business-group-note">{note}</p>
            <LinkList
              links={tasks.map(({ label, route, picked }) => ({
                to: `business/${route}`,
                label,
                ...(picked ? { query: picked } : {}),
              }))}
            />
          </div>
        ))}
      </div>
    </Section>
    <Section
      id="all"
      title="All businesses"
      side={
        <Facts
          facts={[
            {
              term: 'Fees',
              value: 'Shown only when a regulation or a regulator’s own page prints them',
              wide: true,
            },
            {
              term: 'All fee tables',
              value: <SiteLink to="fees">{formatList(feesFrom)} fees</SiteLink>,
              wide: true,
            },
            { term: 'Sources checked', value: formatDate(checkedOn), wide: true },
          ]}
        />
      }
    >
      <Table
        caption="Every business with its licence, who grants it, and the first reason to stop or wait"
        phones="stack"
        rows={businesses}
        rowId={({ id }) => id}
        columns={[
          {
            head: 'Business',
            cell: ({ id, name }) => <SiteLink to={`business/${id}`}>{name}</SiteLink>,
          },
          {
            head: 'Main licence or permit',
            // One below the other: a company can need one of them or all, and the route says which.
            cell: ({ licences }) => (
              <ul role="list">
                {licences.map((licence) => (
                  <li key={licence}>{licence}</li>
                ))}
              </ul>
            ),
          },
          { head: 'Granted by', cell: ({ authorities }) => authorities.join(', ') },
          { head: 'Stop or wait if', cell: ({ stopIf }) => stopIf, small: true },
        ]}
      />
    </Section>
    <Section id="next" title="Where to go from here">
      <NextSteps
        steps={[
          {
            to: 'guide/pia-midstream-downstream-licences',
            label: 'Check whether your activity needs a licence',
            note: 'What the Act says about gas and fuel',
          },
          {
            to: 'fees',
            label: 'Look up a fee',
            note: 'Every schedule, with the page that prints it',
          },
          {
            to: 'calendar',
            label: 'See the next deadlines',
            note: 'Renewals, returns and levies, with the rule behind each',
          },
        ]}
      />
    </Section>
  </>
);

const Name = ({ name, full, to }: Authority) => (
  <>
    {to ? <SiteLink to={to}>{name}</SiteLink> : name}
    {full && ` (${full})`}
  </>
);
