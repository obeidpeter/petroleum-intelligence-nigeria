// Joins the results of the weekly commands into one text, and keeps it in an issue when it runs on
// GitHub. .github/workflows/weekly.yml starts it, and docs/operations.md explains it.
import { join } from 'node:path';
import { root } from './lib/bundle.ts';
import { runWeekly } from './lib/weekly-command.ts';

const { exitCode, output, error } = await runWeekly(process.argv.slice(2), join(root, 'data'));
if (output) console.log(output);
if (error) console.error(error);
process.exitCode = exitCode;
