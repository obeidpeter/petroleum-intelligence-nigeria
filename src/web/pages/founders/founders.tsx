import type { PageProps } from '../../app/page.ts';
import { RouteOverview } from './route-overview.tsx';
import { Roadmap } from './roadmap.tsx';

/** All business routes, or the roadmap of the one in the address. */
export function Founders({ dataset: { founders }, detail }: PageProps) {
  const route = founders.routes.find((item) => item.id === detail);
  return route ? (
    <Roadmap founders={founders} route={route} />
  ) : (
    <RouteOverview founders={founders} />
  );
}
