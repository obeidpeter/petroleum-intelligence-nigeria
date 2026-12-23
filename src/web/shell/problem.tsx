import type { Problem } from '../../shared/rendering.ts';
import { SiteLink } from '../components/link/site-link.tsx';

/** The page for a request that failed or was refused. */
export function ProblemPage({ title, message, requestId }: Problem) {
  return (
    <div class="top flow">
      <h1>{title}</h1>
      <p class="lede">{message}</p>
      {requestId && (
        <p>
          Request id: <code>{requestId}</code>
        </p>
      )}
      <p>
        <SiteLink to="home">Go to the start page</SiteLink>
      </p>
    </div>
  );
}
