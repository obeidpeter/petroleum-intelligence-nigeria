import { describeMissing } from '../../../shared/words.ts';
import { LinkButton } from '../../components/button/button.tsx';
import { NextSteps } from '../../components/link-list/link-list.tsx';
import { Notice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import type { DatasetText } from './dataset.ts';
import { Method, TermsAndCitation } from './parts.tsx';

/** A dataset whose terms allow a link only: what it is, why there are no figures, and where they are. */
export const LinkOnlyPage = (props: DatasetText) => {
  const { name, shortName, lede, sources, url, rules } = props;
  return (
    <>
      <PageTop title={name} place={{ above: [{ to: 'catalogue' }], here: shortName }} lede={lede}>
        <Notice>
          <p>
            <b>This page has no figures.</b> {describeMissing('not-allowed', 'them')} They can be
            read where they are published.
          </p>
        </Notice>
        <p>
          <LinkButton href={url} main>
            Open {sources[0].label}
          </LinkButton>
        </p>
      </PageTop>
      <Method {...props} />
      <TermsAndCitation rules={rules} />
      <Section id="next" title="Where to go from here" hideTitle>
        <NextSteps
          steps={[
            {
              to: `sources/${sources[0].id}`,
              label: 'About the source',
              note: 'Who publishes it, what it covers and what its terms say.',
            },
            {
              to: 'guide/methods-left-out',
              label: 'What the site leaves out, and why',
            },
            { to: 'catalogue', label: 'All series and tables' },
          ]}
        />
      </Section>
    </>
  );
};
