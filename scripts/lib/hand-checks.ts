/**
 * What no request from outside can show. Someone with access to the hosting platform does these
 * after publishing a build that changes the worker, its headers or the hosting.
 */
export const handChecks: { title: string; how: string; pass: string }[] = [
  {
    title: 'The published build is this one',
    how: 'Save a version and deploy it, and ask the platform to change no files.',
    pass: 'The deployment succeeds, and git status shows no changed files.',
  },
  {
    title: 'Nothing is blocked in the browser',
    how: 'Open the site with the browser console open, then open it inside the hosting platform.',
    pass: 'The console shows no errors, and the preview in the platform still loads.',
  },
  {
    title: 'Sign-in keeps others out',
    how: 'While access is restricted, open the site in a private window without signing in.',
    pass: 'A sign-in page or HTTP 401, and nothing of the site. If not, restrict access first.',
  },
  {
    title: 'The platform names the visitor',
    how: 'Publish a temporary build for yourself only, with a route that returns the names, never the values, of the request headers that start with "oai-". Remove it afterwards.',
    pass: 'The list has oai-authenticated-user-id when you are signed in.',
  },
  {
    title: 'A visitor cannot take the identity of a reviewer',
    how: 'Set REVIEWER_USER_IDS to a random made-up value and publish. In the console of the site, request /api/permissions and /api/restricted-check with that value in the oai-authenticated-user-id header. On a public site repeat it signed out. Then remove the setting and publish again.',
    pass: 'The role stays "public-data viewer" and the record gives HTTP 403. If not, never set REVIEWER_USER_IDS.',
  },
  {
    title: 'Logs can be read and hold no questions',
    how: 'Ask the platform for the worker logs of the last hour, successful requests included.',
    pass: 'Entries appear, and none holds the text of a question.',
  },
  {
    title: 'An earlier version can be restored',
    how: 'Deploy the version before this one, look at /healthz, then deploy this one again.',
    pass: 'The version in /healthz changes both times.',
  },
  {
    title: 'The site stays within the limits of the platform',
    how: 'Read the size that the build prints, and ask the assistant ten questions.',
    pass: 'No error page with the number 1102, and steady times.',
  },
];
