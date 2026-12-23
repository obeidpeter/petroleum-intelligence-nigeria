// Visits every address in data/ and reports which still work. docs/operations.md explains it.
import { join } from 'node:path';
import { linkPolicy } from './check-links.config.ts';
import { root } from './lib/bundle.ts';
import { runLinkCheck } from './lib/check-links-command.ts';

const { exitCode, output, error } = await runLinkCheck(
  process.argv.slice(2),
  join(root, 'data'),
  linkPolicy,
);
if (output) console.log(output);
if (error) console.error(error);
process.exitCode = exitCode;
