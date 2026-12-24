import { isPageName } from '../../shared/links.ts';
import type { Problem } from '../../shared/rendering.ts';
import { ButtonRow, LinkButton } from '../components/button/button.tsx';
import { Facts } from '../components/facts/facts.tsx';
import { PageTop } from '../components/page-top/page-top.tsx';

/** The page for a request that failed or was refused. It needs no record and no query. */
export const ProblemPage = ({ title, message, requestId, form }: Problem) => (
  <PageTop
    title={title}
    lede={message}
    {...(requestId
      ? {
          side: {
            label: 'About this problem',
            content: <Facts facts={[{ term: 'Request id', value: <code>{requestId}</code> }]} />,
          },
        }
      : {})}
  >
    <ButtonRow>
      {form && isPageName(form.slice(1)) && (
        <LinkButton to={form.slice(1)}>Back to the form</LinkButton>
      )}
      <LinkButton to="home">Go to the start page</LinkButton>
    </ButtonRow>
  </PageTop>
);
