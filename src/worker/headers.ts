/**
 * Everything a page loads comes from this site, and no script or style stands in the HTML. The JSON
 * beside an island is data, which browsers never run. A script may set the style of an element:
 * browsers count that as a change by the script, so 'unsafe-inline' is not needed.
 *
 * There is no frame-ancestors, and no X-Frame-Options, on purpose. The host may show the site to
 * its owner inside a frame, and its documentation names neither that frame's address nor what
 * happens when a site refuses it. Being framed can do little harm here: no page changes anything on
 * the server. Once a published version shows that no frame is used, add "frame-ancestors 'none'".
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

/** The router adds these to every response, so handlers do not. */
export const securityHeaders = {
  'Content-Security-Policy': contentSecurityPolicy,
  // A year. The names below a custom domain belong to its owner, so they are not included.
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  // Asks search engines not to list the site. Delete this line once everybody may find it.
  'X-Robots-Tag': 'noindex',
};

export const cacheControl = {
  /** API answers and errors. */
  never: 'no-store',
  /** Pages. A browser may keep a copy but asks before each use, because a page names today. */
  page: 'no-cache',
  /** The page with an answer to a form, for one reader. Back shows it again without sending twice. */
  sent: 'private, no-cache',
  /** Data and other files. The same, and not for caches that several people share. */
  revalidate: 'private, max-age=0, must-revalidate',
  /** Files that the build named after their content. They hold code and styles, never data. */
  forever: 'public, max-age=31536000, immutable',
};
