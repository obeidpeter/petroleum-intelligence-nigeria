import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('the workflow has few rights, fixed actions and no expression in a command', async () => {
  const read = (name: string) =>
    readFile(new URL(`../../../.github/workflows/${name}`, import.meta.url), 'utf8');
  const text = await read('weekly.yml');

  assert.match(text, /\npermissions:\n {2}contents: read\n {2}issues: write\n\n/);
  assert.equal(text.match(/permissions:/g)?.length, 1);
  assert.match(text, /\nconcurrency:\n {2}group: weekly\n {2}cancel-in-progress: false\n/);
  assert.match(text, /\n {4}timeout-minutes: \d+\n/);
  assert.match(text, /persist-credentials: false/);

  // Actions are pinned like those of the other workflow.
  const pins = (workflow: string): string[] => workflow.match(/uses: .*/g) ?? [];
  const known = pins(await read('ci.yml'));
  assert.ok(pins(text).length);
  for (const pin of pins(text)) {
    assert.match(pin, /@[0-9a-f]{40} # v\d/);
    assert.ok(known.includes(pin), pin);
  }

  // A result can hold text from any web site, so no command and no expression takes one in.
  const expressions = text.match(/\$\{\{.*?\}\}/g) ?? [];
  assert.deepEqual([...new Set(expressions)].sort(), [
    '${{ !cancelled() }}',
    '${{ github.token }}',
  ]);
  assert.equal(text.match(/github\.token/g)?.length, 1);
  assert.doesNotMatch(text, /GITHUB_ENV|GITHUB_OUTPUT|GITHUB_PATH|pull_request|\bcat\b|\becho\b/);

  // The next step looks at the files of the releases, so no address is asked for twice.
  assert.match(text, /check:links -- --json --skip-releases >/);

  // Monday morning in Lagos, at an odd minute. A new maintainer changes the minute.
  const [, minute, hour] = /cron: '(\d+) (\d+) \* \* 1'/.exec(text) ?? [];
  assert.equal(Number(minute) % 2, 1);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', timeStyle: 'short' });
  assert.match(time.format(Date.UTC(2027, 0, 4, Number(hour), Number(minute))), /^0[5-9]:/);
});
