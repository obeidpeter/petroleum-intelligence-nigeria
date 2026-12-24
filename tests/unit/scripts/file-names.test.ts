import assert from 'node:assert/strict';
import test from 'node:test';
import { linksIn, periodIn, shapeOf } from '../../../scripts/lib/file-names.ts';

const page = new URL('https://publisher.example/reports/list.html');

test('links are read however they are written, and each address once', () => {
  const html = `
    <a href="/files/a.pdf">Report <b>A</b></a>
    <A class=x HREF='b.pdf#page=2'>Report &amp; annex&nbsp;B</A>
    <a href=c.pdf target=_blank>C</a>
    <a href="/files/a.pdf">Again</a>
    <a href="d.pdf?year=2026&amp;month=1">D</a>
    <a name="top">No address</a><a href="">Empty</a>
    <a href="mailto:someone@publisher.example">Mail</a><a href="javascript:void(0)">Script</a>
    <a href="http://[">Broken</a><abbr href="e.pdf">Not a link</abbr>`;
  assert.deepEqual(linksIn(html, page), [
    { url: 'https://publisher.example/files/a.pdf', text: 'Report A' },
    { url: 'https://publisher.example/reports/b.pdf', text: 'Report & annex B' },
    { url: 'https://publisher.example/reports/c.pdf', text: 'C' },
    { url: 'https://publisher.example/reports/d.pdf?year=2026&month=1', text: 'D' },
  ]);
});

test('the text of a link is one short line without control characters', () => {
  const [link] = linksIn(
    `<a href="/a.pdf">Line\n::error::one\u001b[31m\u202e two &#7; ${'x'.repeat(5000)}</a>`,
    page,
  );
  assert.ok(link);
  assert.ok(link.text.length <= 100);
  assert.doesNotMatch(link.text, /[\p{C}]/u);
  assert.match(link.text, /^Line ::error::one \[31m two x/);
});

test('a page made to be slow takes no longer than others', () => {
  const started = performance.now();
  for (const html of [
    '<a '.repeat(1_000_000),
    `<a href="${'x'.repeat(4_000_000)}`,
    `<a href=/a.pdf>${'<'.repeat(4_000_000)}`,
    `<a${' href="'.repeat(500_000)}`,
    '<a href="&'.repeat(400_000),
  ])
    linksIn(html, page);
  assert.ok(performance.now() - started < 5000, `${performance.now() - started} ms`);
});

test('the last month in a name or a text is found', () => {
  for (const [text, period] of [
    ['2026.csv', '2026-12'],
    ['primaryyear2026.csv', '2026-12'],
    ['Nov-2026-Oil-Production.pdf', '2026-11'],
    ['oil_production_january_-_november_2026.pdf', '2026-11'],
    ['Fact%20Sheet%20Sept%202026.pdf', '2026-09'],
    ['report-2026-08.xlsx', '2026-08'],
    ['report_08_2026.xlsx', '2026-08'],
    ['report-20260831.xlsx', '2026-08'],
    ['2026 March to 2026 May', '2026-05'],
    ['December 2025 to March 2026', '2026-03'],
    ['3f2a9c77b1d04e55-gas-2026.pdf', '2026-12'],
    ['0a18c214-2026-487f-9753-f7798dbaa1d1.pdf', undefined],
    ['annual-report.pdf', undefined],
    ['report-1999.pdf', undefined],
    ['%E0%A4%A', undefined],
  ] as const)
    assert.equal(periodIn(text), period, text);
});

test('two files are of one kind when only numbers, months and random codes differ', () => {
  const same = [
    ['https://p.example/a/2025.csv', 'https://p.example/a/2026.csv'],
    ['https://p.example/2025/Nov-2025-Oil.pdf', 'https://p.example/2026/jan-2026-oil.pdf'],
    [
      'https://p.example/0123456789abcdef0123-gas-2025.pdf',
      'https://p.example/fedcba98765432100000-gas-2026.pdf',
    ],
    [
      'https://p.example/Upload-0a18c214-cb11-487f-9753-f7798dbaa1d1.pdf',
      'https://p.example/Upload-9c6b913c-1fa5-4689-94fa-0c7b6a8204b7.pdf',
    ],
  ] as const;
  for (const [a, b] of same) assert.equal(shapeOf(a), shapeOf(b), b);
  const others = [
    ['https://p.example/primary/2025.csv', 'https://p.example/secondary/2026.csv'],
    ['https://p.example/oil-2025.pdf', 'https://p.example/gas-2026.pdf'],
    ['https://p.example/2025.csv', 'https://p.example/2026.pdf'],
    ['https://p.example/2025.csv', 'https://q.example/2026.csv'],
  ] as const;
  for (const [a, b] of others) assert.notEqual(shapeOf(a), shapeOf(b), b);
});
