// Looks whether the publishers' files are still the ones in data/releases/, and whether there are
// new ones. It writes no file. docs/operations.md explains it.
import { join } from 'node:path';
import { releasePolicy } from './check-links.config.ts';
import { root } from './lib/bundle.ts';
import { runReleaseCheck } from './lib/check-releases-command.ts';

const { exitCode, output, error } = await runReleaseCheck(
  process.argv.slice(2),
  join(root, 'data'),
  releasePolicy,
);
if (output) console.log(output);
if (error) console.error(error);
process.exitCode = exitCode;
