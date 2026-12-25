import type { ComponentChildren } from 'preact';
import { siteName } from '../../shared/citation.ts';
import { formatDate } from '../../shared/format.ts';
import { TextButton } from '../components/button/button.tsx';
import { JumpLink } from '../components/link/site-link.tsx';
import { boundaryCredit, Footer } from './footer.tsx';
import { Header } from './header.tsx';
import type { FooterLink, NavigationItem } from './navigation.ts';

interface Props {
  title: string;
  description: string;
  files: {
    /** Runs before the first paint. */
    firstPaint: string;
    styles: readonly string[];
    /** The script of every page, and then the files that it needs at once. */
    main: readonly string[];
  };
  navigation: readonly NavigationItem[];
  /** False while the site has no search page. */
  canSearch: boolean;
  footerLinks: readonly FooterLink[];
  /** The date in Lagos for which the page was worked out. */
  today: string;
  /** The day on which the figures were last checked. */
  checkedOn: string;
  /** The complete address, for a printed page. */
  address: string;
  /** The page fills the window and has no gutters. */
  isWide: boolean;
  children: ComponentChildren;
}

/** Everything around the content of a page. The worker writes it; no script draws it again. */
export function Document({
  title,
  description,
  files: { firstPaint, styles, main },
  navigation,
  canSearch,
  footerLinks,
  today,
  checkedOn,
  address,
  isWide,
  children,
}: Props) {
  const [script, ...needed] = main;
  return (
    <html lang="en-NG" data-today={today}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="application-name" content={siteName} />
        <meta name="color-scheme" content="light dark" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={siteName} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="alternate" type="application/atom+xml" title="What changed" href="/feed.xml" />
        {/* Before the styles, because a script waits for the styles that stand before it. */}
        <script src={firstPaint} />
        {styles.map((path) => (
          <link rel="stylesheet" href={path} key={path} />
        ))}
        {needed.map((path) => (
          <link rel="modulepreload" href={path} key={path} />
        ))}
        <script type="module" src={script} />
      </head>
      <body>
        <JumpLink class="skip" to="main">
          Skip to the page
        </JumpLink>
        <Header navigation={navigation} canSearch={canSearch} />
        <main id="main" tabindex={-1} class={isWide ? 'page-wide' : 'page'}>
          <p class="print-only note">
            {siteName}. Independent reference, not a government publication. The publishers’ own
            documents are the official record. Sources checked {formatDate(checkedOn)}. Boundaries:{' '}
            {boundaryCredit}. <span data-print-address>{address}</span>
          </p>
          {/* parts/kept-pages.ts shows it when the page is from yesterday. */}
          <p class="no-print" role="status" data-new-day hidden>
            A new day has begun since this page was opened.{' '}
            <TextButton data-load-again>Load it again to see the dates of today</TextButton>
          </p>
          {children}
        </main>
        <Footer checkedOn={checkedOn} links={footerLinks} />
      </body>
    </html>
  );
}
