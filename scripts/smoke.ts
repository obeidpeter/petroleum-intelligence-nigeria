// Checks a published copy of the site from outside. docs/operations.md explains it.
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { publicDataset, siteData } from '../src/data/dataset.ts';
import { loadData } from '../src/data/load.ts';
import { securityHeaders } from '../src/worker/headers.ts';
import { importModule, root } from './lib/bundle.ts';
import { handChecks } from './lib/hand-checks.ts';
import { requireCertificateChecks } from './lib/http.ts';
import { exampleAddresses } from './lib/page-kinds.ts';
import { exitCode, formatCheck, smoke } from './lib/smoke.ts';
import type { Closed } from './lib/smoke-gate.ts';

const usage = 'Usage: npm run smoke -- https://site.example [--expect-version x]';

try {
  requireCertificateChecks();
  const { address, expectVersion } = readArguments();
  const accessToken = readAccessToken();
  const data = await loadData(join(root, 'data'));
  const { metrics } = publicDataset(data);
  const { listPages } =
    await importModule<typeof import('../src/web/render.tsx')>('src/web/render.tsx');
  console.log(`Checking ${address.origin}\n`);
  const report = await smoke({
    address,
    expected: metrics,
    pages: listPages(siteData(data)).flatMap(exampleAddresses),
    securityHeaders,
    expectVersion,
    accessToken,
  });
  for (const check of report.checks) console.log(formatCheck(check));

  if (report.closed) console.log(`\n${adviceFor(report.closed, accessToken !== undefined)}`);
  console.log('\nOnly a person can check these:');
  for (const { title, how, pass } of handChecks)
    console.log(`\n- ${title}\n  Do:   ${how}\n  Pass: ${pass}`);
  process.exitCode = exitCode(report);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 2;
}

/** The message never quotes the token, because the output may end up in a log. */
function readAccessToken(): string | undefined {
  const token = process.env['SITE_ACCESS_TOKEN']?.trim();
  if (!token) return undefined;
  // Printable characters without spaces, quotes and backslashes.
  if (!/^[!#-&(-[\]-~]+$/.test(token))
    throw new Error(
      'SITE_ACCESS_TOKEN holds a line break, a space, a quote or another character that cannot be part of a token. Copy the token again.',
    );
  return token;
}

function adviceFor(closed: Closed, hasToken: boolean): string {
  if (closed === 'browsers only')
    return 'This site lets only browsers in, so nothing was checked. Go through the checks above in a browser.';
  const token = hasToken
    ? 'It did not accept the token in SITE_ACCESS_TOKEN.'
    : 'Put an access token from the hosting platform in SITE_ACCESS_TOKEN and run this again.';
  return closed === 'sign-in'
    ? `This site asks visitors to sign in, so nothing behind the sign-in was checked. ${token}`
    : `This site refused the request, so nothing was checked. If it asks for sign-in: ${token}`;
}

function readArguments() {
  const options = { 'expect-version': { type: 'string' } } as const;
  let input;
  try {
    input = parseArgs({ options, allowPositionals: true });
  } catch (error) {
    throw new Error(`${(error as Error).message}\n${usage}`, { cause: error });
  }
  const [text = '', ...others] = input.positionals;
  if (!URL.canParse(text) || others.length) throw new Error(usage);
  const address = new URL(text);
  const local = ['localhost', '127.0.0.1'].includes(address.hostname);
  if (address.protocol !== 'https:' && !(local && address.protocol === 'http:'))
    throw new Error(`The address must start with https:\n${usage}`);
  return { address, expectVersion: input.values['expect-version'] };
}
