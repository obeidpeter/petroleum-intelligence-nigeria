// Exercise the actual built worker, including the response a browser displays.
// Derive all expectations from the original record files, independent of the parser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import worker from '../dist/server/index.js';

const read = (name) =>
  JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
const date = (period) =>
  new Date(period + '-01T00:00:00Z').toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
const ask = async (question) => {
  const response = await worker.fetch(
    new Request('https://pilot.example/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question }),
    }),
  );
  assert.equal(response.status, 200, question);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return response.json();
};

for (const [id, name] of Object.entries({
  combined: 'combined oil and condensate',
  crude: 'crude only',
  gas: 'gross gas production',
  domestic: 'domestic gas sales',
})) {
  const series = read('series/' + id);
  const published = series.observations.filter((r) => r.value !== null);
  const source = read('sources/' + series.source);

  test(
    'API returns each published ' + name + ' observation and recognises missing months',
    async () => {
      for (const row of series.observations) {
        const when = date(row.period);
        const [year, month] = row.period.split('-');
        for (const question of [
          'Show me ' + name + ' during ' + when,
          when + ' — ' + name + '?',
          'Please give the ' + name + ' figure for ' + month + '/' + year,
        ]) {
          const a = await ask(question);
          if (row.value === null) {
            assert.equal(a.kind, 'not_covered', question);
            assert.ok(!a.blocks.some((b) => b.type === 'stat'), question);
            assert.ok(
              a.lines.some((line) => line.text.includes(when)),
              question,
            );
            continue;
          }
          const observed = a.blocks.find((b) => b.type === 'stat');
          assert.equal(a.kind, 'answer', question);
          assert.deepEqual(a.query.measures, [id], question);
          assert.equal(observed?.period, row.period, question);
          assert.equal(observed?.value, row.value, question);
          assert.equal(observed?.unit, series.unit, question);
          assert.equal(observed?.status, row.status, question);
          assert.ok(
            a.sources.some((s) => s.url === source.url),
            question,
          );
          assert.ok(
            a.lines.some((l) => l.text.includes(when) && l.text.includes(series.unit)),
            question,
          );
        }
      }
    },
  );
  test('API computes all consecutive ' + name + ' changes, including their sign', async () => {
    for (const [index, second] of published.entries()) {
      const first = published[index - 1];
      if (!first) continue;
      const question =
        'Compare ' + name + ' in ' + date(first.period) + ' vs ' + date(second.period);
      const a = await ask(question);
      assert.deepEqual(a.query.periods, [first.period, second.period], question);
      assert.equal(
        a.blocks.find((b) => b.type === 'calc' && b.unit === series.unit)?.value,
        second.value - first.value,
        question,
      );
      const percent = a.blocks.find((b) => b.type === 'calc' && b.unit === '%')?.value;
      if (first.value === 0) assert.equal(percent, undefined);
      else
        assert.ok(
          Math.abs(percent - ((second.value - first.value) / first.value) * 100) < 1e-8,
          question,
        );
    }
  });
}

test('API rejects cross-scope requests instead of substituting national production', async () => {
  for (const question of [
    'Where is most domestic gas sold?',
    'How much does a barrel of Nigerian crude cost?',
    'What country produces the most oil?',
    'When was crude oil first discovered?',
    'Which Nigerian university is good for oil and gas?',
    'How do I invest in gas?',
    'Is a barrel of crude 159 litres?',
    'What is the ratio of oil to gas?',
    'What percentage of gas goes to electricity generation?',
    'How big is the oil market in Nigeria?',
    'How much did Mexico produce in crude oil during April 2026?',
    'How much gas did the power sector take in May?',
    'What is gas production per capita?',
    'What is the oil output of OML 30?',
    'What is the cost of gas in July?',
    'What was the value of crude production in USD in August?',
    'What are the prices of oil and gas in Nigeria?',
    'Are there any jobs in the gas industry?',
  ]) {
    const answer = await ask(question);
    assert.ok(['not_covered', 'clarify'].includes(answer.kind), question);
    assert.deepEqual(
      answer.blocks.filter((b) => b.type === 'stat' || b.type === 'calc' || b.type === 'table'),
      [],
      question,
    );
  }
});

// The public API must pass the same grading rules after bundling and JSON serialisation.
// Only the test's system clock changes. No caller can inject a date or a role.
test('the built Worker passes every active golden question over POST /api/ask', async (t) => {
  const { loadCases } = await import('./golden/lib/cases.ts');
  const { grade } = await import('./golden/lib/grade.ts');
  const { readFacts } = await import('./golden/lib/facts.ts');
  const facts = readFacts('data');
  let noon;
  t.mock.method(Date, 'now', () => noon);
  const failures = [];
  for (const { cases } of loadCases('tests/golden')) {
    for (const item of cases) {
      if (item.status !== 'active') continue;
      noon = Date.parse((item.now ?? '2026-12-23') + 'T12:00:00Z');
      const response = await ask(item.question);
      const { problems } = grade(item, response, facts);
      if (problems.length) failures.push({ id: item.id, problems });
      assert.deepEqual(response.sources, response.citations, item.id);
      assert.ok(response.lines.length || response.options?.length, item.id);
      for (const source of response.sources) {
        assert.equal(source.url, read('sources/' + source.id).url, item.id);
        assert.ok(source.period && source.checkedOn, item.id);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('latest shared month is distinct from the newest release of each series', async () => {
  const oil = read('series/combined').observations.filter((o) => o.value !== null);
  const gas = read('series/gas').observations.filter((o) => o.value !== null);
  const common = oil.findLast((o) => gas.some((g) => g.period === o.period));
  const shared = await ask(
    'Give me oil and gross gas for the latest month for which both are available',
  );
  assert.deepEqual(shared.query.periods, [common.period]);
  assert.equal(
    shared.blocks.filter((b) => b.type === 'stat' && b.period === common.period).length,
    2,
  );
  const latest = await ask('Latest oil and latest gas production');
  assert.deepEqual(
    latest.query.periods,
    [...new Set([oil.at(-1).period, gas.at(-1).period])].sort(),
  );
});

test('named final quarters retain missing months, while reported windows use published months', async () => {
  const second = await ask('Show crude production for the last 2 quarters of 2026');
  const rows = read('series/crude').observations.filter((row) => row.period.startsWith('2026'));
  const periods = rows.filter((r) => r.value !== null).map((r) => r.period);
  assert.deepEqual(
    second.query.periods,
    periods.filter((p) => p >= '2026-07'),
  );
  assert.equal(second.coverage.expected, 6);
  const pair = await ask(
    'Production of crude in the first three months of 2026 vs the last three reported months of 2026',
  );
  assert.deepEqual(pair.query.periods, [...periods.slice(0, 3), ...periods.slice(-3)]);
});

test('threshold counts compare full precision and display it in a rescaled table', async () => {
  const a = await ask(
    'From Jan to Nov 2026 how many months did crude output break 1.5 million bpd?',
  );
  const count = read('series/crude').observations.filter(
    (o) => o.period >= '2026-01' && o.period <= '2026-11' && o.value > 1500,
  ).length;
  assert.ok(a.lines.some((l) => l.type === 'Threshold' && l.text.startsWith(count + ' of ')));
  const august = read('series/crude').observations.find((o) => o.period === '2026-08');
  assert.ok(a.lines.some((l) => l.table && l.text.includes((august.value / 1000).toFixed(5))));
});

test('a founder’s budget is checked against startup and working capital', async () => {
  const a = await ask('I have ₦3.5m to put into petroleum, which business can I afford?');
  assert.equal(a.query.intent, 'route');
  assert.ok(a.lines.some((l) => l.text.includes('₦3,500,000') && /working capital/.test(l.text)));
  assert.ok(a.lines.some((l) => /illustrative/i.test(l.text)));
});

test('fractional thresholds refer to a share, not a calendar quarter', async () => {
  const when = '2026-08';
  const value = (id) => read('series/' + id).observations.find((o) => o.period === when).value;
  const share = (100 * value('domestic')) / value('gas');
  for (const [comparison, yes] of [
    ['over a quarter', share > 25],
    ['under 25%', share < 25],
    ['more than half', share > 50],
  ]) {
    const a = await ask(
      'Was the August 2026 volume sold domestically ' + comparison + ' of gross gas production?',
    );
    assert.deepEqual(a.query.measures, ['domestic-share']);
    assert.deepEqual(a.query.periods, [when]);
    assert.equal(a.lines[0].type, 'Threshold');
    assert.ok(a.lines[0].text.startsWith(yes ? 'Yes.' : 'No.'));
    assert.ok(Math.abs(a.blocks.find((b) => b.type === 'stat').value - share) < 1e-8);
  }
});
