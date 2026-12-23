import assert from 'node:assert/strict';
import test from 'node:test';
import { toCsv } from '../../../src/shared/csv.ts';

test('cells are quoted and lines end with CRLF', () => {
  assert.equal(
    toCsv([
      ['period', 'value'],
      ['2026-08', 0],
      ['a "quoted", split\ntext', false],
      [null, undefined],
    ]),
    '"period","value"\r\n"2026-08","0"\r\n"a ""quoted"", split\ntext","false"\r\n"",""\r\n',
  );
  assert.equal(toCsv([]), '');
});
