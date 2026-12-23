import { formatNairaRange } from '../../../shared/format.ts';
import type { BusinessRoute } from '../../../shared/types.ts';
import './route-cards.css';

/** One card for each business route, with a link to its roadmap. */
export function RouteCards({ routes }: { routes: readonly BusinessRoute[] }) {
  return (
    <div class="path-grid">
      {routes.map((route) => (
        <article key={route.id} class="card path-card">
          <span class="tag">{route.capital}</span>
          <h3>{route.name}</h3>
          <p>{route.promise}</p>
          <p class="small">Startup planning range · {formatNairaRange(route.startup_ngn)}</p>
          <a href={`#founders/${route.id}`}>
            Read roadmap <span class="sr-only">for {route.name}</span>
          </a>
        </article>
      ))}
    </div>
  );
}
