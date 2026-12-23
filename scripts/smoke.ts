// Checks a published copy of the site from outside. docs/operations.md explains it.
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadData } from '../src/data/load.ts';
import { securityHeaders } from '../src/worker/headers.ts';
import { root } from './lib/bundle.ts';
import { handChecks } from './lib/hand-checks.ts';
import { requireCertificateChecks } from './lib/http.ts';
import { exitCode, formatCheck, smoke } from './lib/smoke.ts';

const usage = 'Usage: npm run smoke -- https://site.example [--expect-version x]';
const accessToken = process.env['SITE_ACCESS_TOKEN'];

try {
  requireCertificateChecks();
  const { address, expectVersion } = readArguments();
  const { series } = await loadData(join(root, 'data'));
  const expectedMonths = Object.fromEntries(
    series.map((item) => [item.id, item.observations.map((row) => row.period)]),
  );
  console.log(`Checking ${address.origin}\n`);
  const report = await smoke({
    address,
    expectedMonths,
    securityHeaders,
    expectVersion,
    accessToken,
  });
  for (const check of report.checks) console.log(formatCheck(check));

  if (report.signIn)
    console.log(
      '\nThis site asks visitors to sign in, so nothing behind the sign-in was checked. ' +
        (accessToken
          ? 'It did not accept the token in SITE_ACCESS_TOKEN.'
          : 'Put an access token from the hosting platform in SITE_ACCESS_TOKEN and run this again.'),
    );
  console.log('\nOnly a person can check these:');
  for (const { title, how, pass } of handChecks)
    console.log(`\n- ${title}\n  Do:   ${how}\n  Pass: ${pass}`);
  process.exitCode = exitCode(report);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 2;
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
