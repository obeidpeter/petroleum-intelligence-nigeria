import assert from 'node:assert/strict';
import test from 'node:test';
import { refineGuidance } from '../../../src/assistant/guidance.ts';
import { trace } from '../../../src/assistant/pipeline.ts';
import { realContext as ctx } from '../../fixtures/assistant.ts';

const ask = (q: string) => trace(q, ctx).response;
function answered(q: string) {
  const base = ask(q);
  const result = refineGuidance(q, ctx, base, ask) ?? base;
  assert.equal(result.kind, 'answer', q);
  assert.ok(result.citations.length && result.links.length, q);
  return result;
}

test('the category answer includes both editions and the action to resolve their conflict', () => {
  const result = answered('Should my gas logistics software permit be Major or Specialized?');
  const words = JSON.stringify(result.blocks);
  assert.match(words, /PDF guide lists it as Specialised/);
  assert.match(words, /Word edition lists it as Major/);
  assert.match(words, /Ask NMDPRA in writing/);
  for (const id of ['nmdpra-service', 'nmdpra-service-guidelines-2023'])
    assert.ok(result.citations.some((c) => c.id === id));
});

test('service permit renewal uses the right event and keeps the text on incompatible deadlines', () => {
  for (const body of ['nuprc', 'nmdpra']) {
    const event = ctx.data.calendar.find((e) => e.id === body + '-service-permit-renewal')!;
    const result = answered('When should we renew our ' + body.toUpperCase() + ' service permit?');
    assert.ok(result.query.entities.includes('event/' + event.id));
    for (const text of [event.rule, event.text])
      assert.ok(result.blocks.some((b) => b.type === 'text' && b.text === text));
  }
});

test('fees include the service charge of the named regulator and distinguish name reservation from reserves', () => {
  for (const [body, q] of [
    [
      'nuprc',
      'How much is a General OGISP permit on the NUPRC portal including the service charge?',
    ],
    [
      'nmdpra',
      'NMDPRA General service permit fee under the 2024 regulations including application?',
    ],
  ]) {
    const table = ctx.data.fees.find((t) => t.id === body + '-service-permits')!;
    const amounts = table.rows
      .filter((r) => r.id.startsWith('general-category-'))
      .map((r) => Number(r.amount));
    const result = answered(q!);
    assert.ok(result.citations.some((c) => c.id === table.source));
    assert.ok(
      result.blocks.some(
        (b) =>
          b.type === 'table' &&
          b.rows.some((row) => row.includes(amounts.reduce((x, y) => x + y, 0))),
      ),
    );
  }
  const cac = answered('What does the CAC schedule charge to reserve a small company name?');
  assert.ok(cac.citations.some((c) => c.id === 'cac-fees'));
  assert.ok(!cac.query.entities.includes('term/reserves'));
});

test('definitions, remits and legal explanations should use the relevant record', () => {
  for (const [q, id] of [
    ['What exactly is associated gas?', 'term/associated-gas'],
    ['What qualifies as an active rig in the NUPRC reports?', 'term/active-rig'],
    ['What sectors of the petroleum industry does NMDPRA regulate?', 'term/nmdpra'],
    [
      'Under the PIA what is the host community contribution based on?',
      'guide/pia-host-community-money',
    ],
    [
      'What exceptions to the prohibition on gas flaring does the PIA allow?',
      'guide/pia-gas-flaring',
    ],
  ] as const)
    assert.ok(answered(q).query.entities.includes(id), q);
});

test('an unsupported date, place, extra task or different scope cannot be discarded', () => {
  const base = { ...ask('What is a barrel?'), kind: 'not_covered' as const };
  const noRetry = (): never => assert.fail('must not silently drop part of this question');
  for (const q of [
    'What is the Major NMDPRA service permit fee under the 2037 regulations?',
    'When must I renew my NUPRC service permit issued in February?',
    'What do both NUPRC and NMDPRA charge for the major permit?',
    'What exactly is associated gas in Kano?',
    'Is gas logistics software Major or Specialised for NUPRC?',
    'How is a 99% host community contribution calculated?',
    'What exceptions to gas flaring are allowed in 1998?',
    'How much to reserve a company name at CAC and get a service permit?',
    'What parts of the industry does NMDPRA regulate in Rivers?',
  ])
    assert.equal(refineGuidance(q, ctx, base, noRetry), undefined, q);
  assert.equal(
    refineGuidance('What exactly is associated gas?', ctx, { ...base, kind: 'denied' }, noRetry),
    undefined,
  );
});

test('combined planning amounts keep both components, the route and the caveats', () => {
  for (const route of ctx.data.routes) {
    const result = answered(
      'What is the estimated range for start-up costs plus working capital for ' + route.name + '?',
    );
    assert.ok(result.query.entities.includes('route/' + route.id));
    const { startup, workingCapital } = route;
    if (!startup || !workingCapital) {
      assert.match(result.title, /no total/);
      continue;
    }
    const ranges = [
      startup,
      workingCapital,
      { low: startup.low + workingCapital.low, high: startup.high + workingCapital.high },
    ];
    for (const { low, high } of ranges) {
      assert.ok(
        result.blocks.some(
          (b) => b.type === 'table' && b.rows.some((r) => r[1] === low && r[2] === high),
        ),
      );
    }
    assert.match(result.title, /estimated combined cost/);
    assert.ok(result.blocks.some((b) => b.type === 'text' && b.text === route.workingCapitalBasis));
  }
});

test('no combined range for a quote with changed scope, a comparison or working capital alone', () => {
  const base = { ...ask('What is a barrel?'), kind: 'not_covered' as const };
  for (const q of [
    'Working capital for gas logistics software?',
    'Startup and working capital in 2020 for LPG distribution?',
    'Startup and working capital for petroleum haulage in Kano?',
    'Startup and working capital for gas logistics software and LPG distribution?',
    'Startup and working capital excluding permits for oilfield equipment maintenance?',
    'Startup and working capital for gas logistics software in US dollars?',
  ])
    assert.equal(
      refineGuidance(q, ctx, base, () => assert.fail('Scope changed')),
      undefined,
      q,
    );
});

test('ambiguous service fees ask the reader to choose the regulator and retain the category', () => {
  for (const category of ['', 'major ']) {
    const q = 'How much is a ' + category + 'service permit?';
    const reply = refineGuidance(q, ctx, ask(q), ask);
    assert.equal(reply?.kind, 'clarify');
    assert.equal(reply.options?.length, 2);
    for (const item of reply.options ?? []) {
      assert.ok(item.question.includes(category));
      assert.ok(ask(item.question).query.entities.includes('body/' + item.label.toLowerCase()));
    }
  }
  assert.ok(
    answered('How much does an upstream service permit cost?').citations.some(
      (c) => c.id === 'nuprc-fees',
    ),
  );
});

test('licence class and flaring exceptions are read in context', () => {
  const result = answered('What license is required to distribute engine oil in Nigeria?');
  assert.match(result.title, /Lubricant Storage and Sales Licence/);
  assert.match(JSON.stringify(result.blocks), /class in writing/);
  const law = answered('When is gas flaring permitted under the Petroleum Industry Act?');
  assert.match(JSON.stringify(law.blocks), /emergency.*exemption.*safety/);
});
