// Tells the site from a sign-in page, a refusal and any other page, by its first answer.
import { isRedirect } from './http.ts';

export interface Reply {
  status: number;
  type: string;
  headers: Headers;
  body: string;
}

/** Why the site let the script see nothing. */
export type Closed = 'sign-in' | 'refused' | 'browsers only';

interface FirstLook {
  /** "site" also when the page is broken but still recognisable. */
  kind: 'site' | 'another page' | Closed;
  detail: string;
}

/** Every page names the site in its head. A sign-in page may have that name in its title. */
export const namesSite = ({ body }: Reply): boolean =>
  /<meta\b[^>]*\bname="application-name"[^>]*\bcontent="Petroleum Intelligence Nigeria"/.test(body);

const signInText = /\b(?:sign|log)[ -]?[io]n\b|\bcontinue with\b/i;
const signInAddress =
  /(?<![a-z0-9])(?:sign[-_]?[io]n|log[-_]?[io]n|accounts?|o?auth(?:\d|orize|orization|enticate|entication)?|openid|oidc|sso|saml\d?|access|identity|idp)(?![a-z0-9])/i;

export function firstLook(page: Reply, address: URL): FirstLook {
  const { status, type, headers, body } = page;
  // Set when a check for browsers takes the place of the page, whatever the status.
  if (headers.get('cf-mitigated') === 'challenge')
    return {
      kind: 'browsers only',
      detail: `The site answered HTTP ${status} with a check that only a browser can pass.`,
    };
  if (status === 401)
    return { kind: 'sign-in', detail: 'The site answered HTTP 401. It asks for sign-in.' };
  if (status === 403)
    return {
      kind: 'refused',
      detail:
        'The site refused the request (HTTP 403). It asks for sign-in, or it blocks automated tools.',
    };
  if (isRedirect(status)) return judgeRedirect(status, headers.get('location'), address);

  const named = namesSite(page);
  const hasAssets = assetPaths(body).some((path) => path.startsWith('/assets/'));
  if (named && hasAssets) return { kind: 'site', detail: '' };
  if (status === 200 && type === 'text/html' && signInText.test(body))
    return { kind: 'sign-in', detail: 'The site answered with a sign-in page.' };
  if (named || hasAssets) return { kind: 'site', detail: '' };
  if (status === 429)
    return {
      kind: 'another page',
      detail: 'The site asked for fewer requests (HTTP 429). Try again later.',
    };
  return {
    kind: 'another page',
    detail:
      status === 200
        ? 'This is not a page of the site: it does not name the site and has no file in /assets/.'
        : `/ gives HTTP ${status} and not 200.`,
  };
}

function judgeRedirect(status: number, location: string | null, address: URL): FirstLook {
  if (location === null || !URL.canParse(location, address))
    return { kind: 'another page', detail: `/ gives HTTP ${status} without a usable address.` };
  const { origin, host, pathname, search } = new URL(location, address);
  // The part after "?" can hold the key of a visit.
  const target = `${origin}${pathname}`;
  if (signInAddress.test(`${host}${pathname}`))
    return { kind: 'sign-in', detail: `The site sends visitors to a sign-in page at ${target}.` };
  // A site that has moved keeps its first page at "/".
  if (host !== address.host && (pathname !== '/' || search))
    return {
      kind: 'sign-in',
      detail: `The site sends visitors to ${target}, which is probably a sign-in page.`,
    };
  return {
    kind: 'another page',
    detail: `/ gives HTTP ${status} and leads to ${target}. If the site has moved, check that address.`,
  };
}

/** The scripts, stylesheets and icons that the page names on this site. */
export function assetPaths(html: string): string[] {
  const paths = new Set<string>();
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    if (/^<link/i.test(tag) && !/\brel="?(?:stylesheet|modulepreload|icon)\b/i.test(tag)) continue;
    const path = /\b(?:src|href)="(\/(?!\/)[^"]*)"/i.exec(tag)?.[1];
    if (path) paths.add(path);
  }
  return [...paths];
}
