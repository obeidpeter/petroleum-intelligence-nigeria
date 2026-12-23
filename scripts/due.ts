// Lists what needs a person: figures to load, dates to confirm and records to review. It reads
// data/ and makes no requests. docs/operations.md explains it.
import { keepOut } from './check-links.config.ts';
import { root } from './lib/bundle.ts';
import { runDue } from './lib/due-command.ts';

const { exitCode, output, error } = await runDue(process.argv.slice(2), root, keepOut);
if (output) console.log(output);
if (error) console.error(error);
process.exitCode = exitCode;
