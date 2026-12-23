import { useErrorBoundary, useLayoutEffect, useRef } from 'preact/hooks';
import { useDataset } from './dataset.ts';
import { useDrawer } from './drawer.ts';
import { homePage } from './pages.ts';
import { useRoute } from './route.ts';
import { Sidebar } from './sidebar.tsx';
import { Topbar } from './topbar.tsx';
import './app.css';

export function App() {
  const dataset = useDataset();
  const route = useRoute(typeof dataset === 'object');
  const drawer = useDrawer(route);
  const [crash] = useErrorBoundary((error) => console.error(error));
  const main = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (!route) return;
    document.title = `${route.page.title} | Petroleum Intelligence Nigeria`;
    if (route.visit === 0) return;
    // A change of page starts at the top, and the keyboard and screen reader continue there.
    scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [route]);

  const skip = (event: Event) => {
    // The address names the page, so the link must not change it.
    event.preventDefault();
    main.current?.focus();
    main.current?.scrollIntoView();
  };

  return (
    <>
      <a class="skip" href="#main" onClick={skip}>
        Skip to content
      </a>
      <div class="shell">
        <Sidebar current={route?.page} open={drawer.open} elementRef={drawer.sidebar} />
        <div class="workspace">
          <Topbar
            page={route?.page ?? homePage}
            menuOpen={drawer.open}
            menuRef={drawer.button}
            onMenu={drawer.toggle}
          />
          <main id="main" tabindex={-1} ref={main}>
            {crash || dataset === 'failed' ? (
              <DataUnavailable />
            ) : dataset === 'loading' || !route ? (
              <p class="loading" role="status">
                Loading the petroleum pilot…
              </p>
            ) : (
              <route.page.component key={route.visit} dataset={dataset} detail={route.detail} />
            )}
          </main>
          <footer class="footer">
            <span>Petroleum Intelligence Nigeria · Public data pilot</span>
            <a href="#sources">Sources, coverage and methodology</a>
          </footer>
        </div>
      </div>
      {drawer.open && (
        <button
          type="button"
          class="backdrop"
          aria-label="Close navigation"
          tabindex={-1}
          onClick={drawer.dismiss}
        />
      )}
    </>
  );
}

const DataUnavailable = () => (
  <div class="card pad">
    <h1>Data unavailable</h1>
    <p>Refresh the page to retry.</p>
    <button class="button" type="button" onClick={() => location.reload()}>
      Refresh page
    </button>
  </div>
);
