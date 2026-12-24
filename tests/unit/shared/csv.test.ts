import assert from 'node:assert/strict';
import test from 'node:test';
import { byteOrderMark, toCsv } from '../../../src/shared/csv.ts';

test('the file starts with its mark, cells are quoted and lines end with CRLF', () => {
  assert.equal(
    toCsv([
      ['period', 'value'],
      ['2026-08', 0],
      ['a "quoted", split\ntext', false],
      [null, undefined],
    ]),
    '\uFEFF"period","value"\r\n"2026-08","0"\r\n"a ""quoted"", split\ntext","false"\r\n"",""\r\n',
  );
  assert.equal(toCsv([]), byteOrderMark);
});

test('a text that a spreadsheet would run as a formula is made harmless', () => {
  const cells = (...row: unknown[]) => toCsv([row]).slice(1, -2);
  assert.equal(
    cells('=HYPERLINK("https://x.example")', '@SUM(1)', '+53% or more', '-A1', '\t=1', '\r=1'),
    `"'=HYPERLINK(""https://x.example"")","'@SUM(1)","'+53% or more","'-A1","'\t=1","'\r=1"`,
  );
  // Numbers, a lone dash and texts with a sign inside stay as they are.
  assert.equal(
    cells(-5.2, 0, '-5.2', '+3 %', '-', '1-5', '2026-01', 'a=b', null),
    '"-5.2","0","-5.2","+3 %","-","1-5","2026-01","a=b",""',
  );
});
