import assert from 'node:assert/strict';
import test from 'node:test';
import { refineFacilities } from '../../../src/assistant/facilities.ts';
import { trace } from '../../../src/assistant/pipeline.ts';
import { formatPeriod } from '../../../src/shared/periods.ts';
import { realContext as ctx } from '../../fixtures/assistant.ts';

const original = (q: string) => trace(q, ctx).response;
function facility(id: string) {
  const record = ctx.data.assets.find((r) => r.id === id);
  assert.ok(record);
  return record;
}

function checked(q: string, id: string) {
  const base = original(q);
  const out = refineFacilities(q, ctx, base, original) ?? base;
  assert.equal(out.kind, 'answer', q);
  assert.ok(out.query.entities.includes(`asset/${id}`), q);
  assert.ok(
    out.citations.some((c) => facility(id).evidence.some((e) => e.source === c.id)),
    q,
  );
  assert.ok(
    out.links.some((l) => l.href.includes(id)),
    q,
  );
  assert.doesNotMatch(out.interpretation, /no exact answer/i);
  return out;
}

test('planned capacity is distinguished from output and retains its data source', () => {
  const id = 'azikel-refinery';
  const cap = facility(id).capacity;
  assert.ok(cap);
  const reply = checked('What is the planned capacity of Azikel refinery?', id);
  const value = reply.blocks.find((b) => b.type === 'stat');
  assert.equal(value?.value, cap.value);
  assert.equal(value?.unit, cap.unit);
  assert.match(value?.label ?? '', /planned/i);
  assert.ok(reply.citations.some((c) => c.id === cap.source));
});

test('competing claims cite both speakers and return only the published capacity', () => {
  const asset = facility('dangote');
  const cap = asset.capacity;
  const fact = asset.evidence.find((e) => e.supports.includes('lower capacity'));
  assert.ok(cap && fact?.date);
  const month = formatPeriod(fact.date.slice(0, 7));
  const reply = checked(
    `Does the Dangote refinery capacity match NMDPRA’s ${month} figure?`,
    asset.id,
  );
  assert.ok(reply.title.includes('differ'));
  assert.ok(reply.blocks.some((b) => b.type === 'text' && b.text.includes(fact.supports)));
  assert.deepEqual(
    reply.blocks.flatMap((b) => (b.type === 'stat' ? [b.value] : [])),
    [cap.value],
  );
  for (const source of [cap.source, fact.source])
    assert.ok(reply.citations.some((c) => c.id === source));
});

test('a refinery status during the source month is not a production quantity', () => {
  const plant = facility('warri-refinery');
  assert.ok(plant.statusAsOf);
  const month = formatPeriod(plant.statusAsOf.slice(0, 7));
  const response = checked(`Was Warri refinery producing in ${month}?`, plant.id);
  assert.ok(response.interpretation.includes(month));
  assert.equal(
    response.blocks.some((b) => b.type === 'stat'),
    false,
  );
  assert.match(response.title, /not running/i);
});

test('a dated status is surfaced when the user requests the latest record', () => {
  const reply = checked('What is the latest operating status of NLNG Train 7?', 'nlng-train-7');
  assert.match(reply.title, /under construction, as of/i);
});

test('the pipeline lists only documented states in the title, separate from approximate route notes', () => {
  const reply = checked('Which states does your map link to the AKK pipeline?', 'akk');
  assert.ok(reply.title.includes(facility('akk').geography));
  assert.doesNotMatch(reply.title, /Nasarawa|Niger State/i);
});

test('precision questions carry the original positioning method without disclosing coordinates', () => {
  for (const [id, q] of [
    ['dangote', 'Is the map pin for Dangote Petroleum Refinery its exact location?'],
    ['warri-refinery', 'How accurate is the map marker for Warri refinery?'],
    ['anoh', 'Is the position of the ANOH plant exact?'],
  ] as const) {
    const asset = facility(id);
    const out = checked(q, id);
    assert.match(out.title, /approximate/i);
    assert.ok(out.blocks.some((b) => b.type === 'text' && b.text.includes(asset.precisionNote)));
    for (const coordinate of asset.point)
      assert.ok(!JSON.stringify(out).includes(String(coordinate)));
  }
});

test('project status and map precision are independent of output queries', () => {
  assert.match(
    checked('What is the latest reported status of the NLNG Train 7 project?', 'nlng-train-7')
      .title,
    /under construction/i,
  );
  const plant = facility('uquo-gas-plant');
  const reply = checked('How precise is the mapped position of Uquo gas plant?', plant.id);
  assert.ok(reply.blocks.some((b) => b.type === 'text' && b.text.includes(plant.precisionNote)));
});

test('equipment ratings require matching units and the right facility type', () => {
  for (const [id, q] of [
    ['azikel-refinery', 'What refining capacity is planned for Azikel in bpd?'],
    ['dangote', 'How many barrels a day is Dangote refinery designed to refine?'],
    [
      'amukpe-escravos-crude-pipeline',
      'How many barrels per day is the Amukpe-Escravos pipeline designed to carry?',
    ],
  ] as const) {
    const capacity = facility(id).capacity;
    assert.ok(capacity);
    const value = checked(q, id).blocks.find((b) => b.type === 'stat');
    assert.equal(value?.value, capacity.value);
    assert.equal(value?.unit, capacity.unit);
  }
});

test('a liquid type can be stated only when a source classifies it', () => {
  const out = checked('Which kind of liquid comes from Akpo FPSO?', 'akpo-fpso');
  assert.match(out.title, /condensate/i);
  assert.ok(out.citations.some((c) => c.id === 'oil'));
});

test('survey questions describe the map source and preserve route limitations', () => {
  for (const [id, q] of [
    ['akk', 'Was the AKK pipeline route taken from a survey?'],
    [
      'escravos-lagos-pipeline-system',
      'Is the route drawn for the Escravos–Lagos pipeline based on a survey?',
    ],
    ['anoh', 'Is the map marker for ANOH based on a survey?'],
  ] as const) {
    const asset = facility(id);
    const reply = checked(q, id);
    assert.ok(reply.blocks.some((b) => b.type === 'text' && b.text.includes(asset.precisionNote)));
    assert.match(reply.title, /approximate/);
    if (asset.precision === 'corridor') assert.match(reply.title, /route/);
    assert.doesNotMatch(JSON.stringify(reply), /found no exact answer/);
  }
});

test('a vessel question cites the field and its associated FPSO', () => {
  const reply = checked('Which FPSO takes production from Akpo West?', 'akpo-west');
  assert.match(reply.title, /Akpo FPSO/);
  assert.ok(reply.query.entities.includes('asset/akpo-fpso'));
  assert.ok(reply.citations.some((c) => c.id === 'nnpc-akpo-west'));
});

test('product classification follows the source statement, not the terminal name', () => {
  for (const [id, label] of [
    ['agbami-fpso', 'Agbami'],
    ['akpo-fpso', 'Akpo'],
  ] as const) {
    const reply = checked(`How does NUPRC classify the liquid from the ${label} FPSO?`, id);
    assert.match(reply.title, /condensate/i);
    assert.ok(reply.citations.some((c) => c.id === 'oil'));
  }
});

test('the fallback preserves unresolved qualifiers, other periods, restricted requests and ambiguity', () => {
  for (const question of [
    'What is the planned capacity of Azikel refinery in cubic metres per second?',
    'What is the planned capacity of Azikel refinery in million barrels a day?',
    'How many litres per day is the Dangote refinery designed to process?',
    'How many barrels per day is the ANOH plant designed to process?',
    'What is the current refining capacity of the Uquo gas processing plant?',
    'What type of liquid is produced at the Akpo FPSO in September 2021?',
    'What type of liquid is produced at the Bonga FPSO?',
    'Does Dangote refinery capacity match NMDPRA’s January 2016 figure?',
    'Was Warri refinery producing in January 2016?',
    'How many barrels did Warri refinery produce in November 2026?',
    'Give me the exact route coordinates of the Escravos-Lagos pipeline',
    'Was the AKK pipeline surveyed?',
    'Was the route of AKK surveyed in May 2022?',
    'Was the map marker for ANOH surveyed by Shell?',
    'Is the route for ANOH gas plant based on a survey?',
    'What is the exact location of the AKK pipeline?',
    'What is the latest status of NLNG Train 7 and Warri refinery?',
    'How does NMDPRA classify the liquid from the Akpo FPSO?',
    'Which FPSO receives production from Akpo West in 1999?',
    'Give me private ministry records on Azikel refinery capacity',
  ]) {
    const out = refineFacilities(question, ctx, original(question), original);
    assert.equal(out, undefined, question);
  }
  const question = 'What is the planned capacity of Azikel refinery?';
  assert.equal(
    refineFacilities(question, ctx, { ...original(question), kind: 'denied' }, original),
    undefined,
  );
});
