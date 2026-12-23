import { PageTop } from '../../../../src/web/components/page-top/page-top.tsx';

export const AwaitedPage = ({ names }: { names: readonly string[] }) => (
  <PageTop title="Pages that are not built yet" lede={names.length ? names.join(', ') : 'None'} />
);
