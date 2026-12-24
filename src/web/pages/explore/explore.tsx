import { Island } from '../../components/island/island.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import type { QueryNotice } from '../../lib/query.ts';
import type { ExplorerProps } from './explorer.island.tsx';

export interface ExploreProps {
  notices: readonly QueryNotice[];
  explorer: ExplorerProps;
}

export const ExplorePage = ({ notices, explorer }: ExploreProps) => (
  <>
    <PageTop title="Explore the national figures">
      <AddressNotice notices={notices} />
    </PageTop>
    <Island of="explore/explorer" when="now" props={explorer} />
    <Section id="next" title="Where to go from here">
      <NextSteps
        steps={[
          {
            to: 'catalogue',
            label: 'Look up one measure or table',
            note: 'Its method, its limits, every month on record and its files',
          },
          {
            to: 'changes',
            label: 'See what the newest files changed',
            note: 'New months and restated figures, with the date of each',
          },
          {
            to: 'guide/methods-statuses',
            label: 'Read what provisional and revised mean',
            note: 'And why a month can have no figure',
          },
        ]}
      />
    </Section>
  </>
);
